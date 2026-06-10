# Order Creation Flow - Bug Analysis & Fix Implementation

**Date:** 2026-06-10  
**Branch:** `cap5-bug-fixing`  
**Status:** ✅ Implemented

---

## Executive Summary

This document details the analysis of the order creation flow, identification of bugs, and implementation of fixes for the fullstack e-commerce application.

### Issues Identified

1. **Critical Bug:** Race condition in stock deduction (root cause - not fixed in this PR)
2. **Missing Feature:** Order address collection (implemented in this PR)

---

## Part 1: Root Cause Analysis - Race Condition in Stock Deduction

### The Problem

**Location:** `OrderService.java` lines 44, 50, 90-94

**Bug Type:** Lost Update / Race Condition

**Severity:** 🔴 Critical - Production Data Corruption Risk

### Technical Details

#### Vulnerable Code

```java
@Transactional
public Order createOrder(Order order, String email) {
    // ...
    List<Stock> stocks = orderStrategy.findStocks(orderDetails);  // ❌ READ without lock
    // ...
    deductStock(stocks, quantityByProduct);  // ❌ WRITE without protection
    return orderRepository.save(order);
}

private void deductStock(List<Stock> stocks, Map<UUID, Integer> quantityByProduct) {
    for (Stock stock : stocks) {
        stock.setQuantity(stock.getQuantity() - quantityByProduct.get(...));  // ❌ Lost update
        stockRepository.save(stock);
    }
}
```

#### Race Condition Scenario

| Time | Order A (qty=5) | Order B (qty=3) | Stock Value | Expected | Actual |
|------|-----------------|-----------------|-------------|----------|--------|
| T1   | READ stock=10   | -               | 10          | -        | -      |
| T2   | -               | READ stock=10   | 10          | -        | -      |
| T3   | calc: 10-5=5    | -               | 10          | -        | -      |
| T4   | -               | calc: 10-3=7    | 10          | -        | -      |
| T5   | WRITE stock=5   | -               | 5           | 5        | 5      |
| T6   | -               | WRITE stock=7   | 7           | **2**    | **7 ❌** |

**Result:** Stock shows 7 instead of 2. Order A's deduction (5 units) is completely lost!

### Root Cause

1. **No pessimistic locking:** `findStocks()` reads stock without `SELECT ... FOR UPDATE`
2. **No optimistic locking:** `Stock` entity has no `@Version` field
3. **Read-modify-write pattern:** Stock update uses non-atomic operations
4. **Insufficient isolation:** Default `READ_COMMITTED` doesn't prevent lost updates

### Impact

- **Overselling:** Products sold beyond available stock
- **Inventory corruption:** Stock levels become incorrect
- **Financial loss:** Fulfillment issues due to insufficient inventory
- **Silent failure:** No exception thrown, no error logged
- **Production risk:** Works in single-threaded tests, fails under concurrent load

### Why This Is a Root Cause Bug (Not a Symptom)

✅ **Causes data corruption**  
✅ **Silent failure mode**  
✅ **Concurrency issue** (architectural flaw)  
✅ **Production critical** (financial impact)  
✅ **Not caught by existing tests** (tests are single-threaded)

### Recommended Fix (NOT IMPLEMENTED IN THIS PR)

#### Solution: Add Pessimistic Locking

**Changes Required:**

1. **Add locking to StockRepository**

```java
@Lock(LockModeType.PESSIMISTIC_WRITE)
@Query("SELECT s FROM Stock s WHERE s.id IN :stockIds")
List<Stock> findByIdsForUpdate(@Param("stockIds") List<StockId> stockIds);
```

2. **Update OrderService to use locked reads**

```java
@Transactional
public Order createOrder(Order order, String email) {
    resolveUser(order, email);
    Set<OrderDetail> orderDetails = mergeDuplicateProducts(order.getOrderDetails());
    Map<UUID, Integer> quantityByProduct = orderDetails.stream()
            .collect(Collectors.toMap(d -> d.getProduct().getId(), OrderDetail::getQuantity));

    List<Stock> stocks = orderStrategy.findStocks(orderDetails);
    
    // ✅ Lock stocks before deduction
    List<StockId> stockIds = stocks.stream().map(Stock::getId).toList();
    List<Stock> lockedStocks = stockRepository.findByIdsForUpdate(stockIds);
    
    // Validate again after locking (stock may have changed)
    validateStockAvailability(lockedStocks, quantityByProduct);

    order.getOrderDetails().clear();
    orderRepository.save(order);

    order.getOrderDetails().addAll(buildOrderDetails(order, lockedStocks, quantityByProduct));
    deductStock(lockedStocks, quantityByProduct);
    return orderRepository.save(order);
}

private void validateStockAvailability(List<Stock> stocks, Map<UUID, Integer> required) {
    for (Stock stock : stocks) {
        UUID productId = stock.getProduct().getId();
        if (stock.getQuantity() < required.get(productId)) {
            throw new OrderNotProcessableException(
                "Insufficient stock for product " + productId);
        }
    }
}
```

**Why Pessimistic Locking?**
- ✅ Simpler implementation (no retry logic)
- ✅ Guaranteed consistency
- ✅ Better for high-contention scenarios (e-commerce)
- ✅ No database migration needed

**Trade-offs:**
- ⚠️ Slightly lower throughput (locks held during transaction)
- ⚠️ Potential deadlocks (mitigated by consistent lock ordering)

---

## Part 2: Missing Feature - Order Address Collection

### The Problem

**Location:** Order creation flow (frontend + backend)

**Issue Type:** Missing Feature / Incomplete Implementation

**Severity:** 🟡 High - Orders Cannot Be Fulfilled Without Address

### Analysis

The order creation flow was incomplete:
1. `OrderRequestDto` only contained `items` (no address field)
2. `OrderMapper.toEntity()` only built `orderDetails` (no address mapping)
3. `Order` entity has `@Embedded Address address` field that remained `null`
4. Frontend cart checkout had no address input
5. Database allows `NULL` for address fields (no constraint)

**This is NOT a bug** - it's an incomplete feature. Orders were being created successfully but without delivery information, making fulfillment impossible.

### Implementation

This PR implements the complete address collection flow.

---

## Changes Made

### Backend Changes

#### 1. Update DTOs

**File:** `OrderRequestDto.java`

```java
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class OrderRequestDto {
    private List<OrderItemRequestDto> items;
    private AddressDto address;  // ✅ ADDED
}
```

#### 2. Update Mappers

**File:** `AddressMapper.java`

```java
public Address toEntity(AddressDto dto) {
    return Address.builder()
            .country(dto.getCountry())
            .city(dto.getCity())
            .county(dto.getCounty())
            .streetAddress(dto.getStreetAddress())
            .build();
}
```

**File:** `OrderMapper.java`

```java
public Order toEntity(OrderRequestDto dto) {
    Set<OrderDetail> details = dto.getItems().stream()
            .map(item -> OrderDetail.builder()
                    .product(Product.builder().id(item.getProductId()).build())
                    .quantity(item.getQuantity())
                    .build())
            .collect(Collectors.toSet());

    return Order.builder()
            .orderDetails(details)
            .address(dto.getAddress() != null ? addressMapper.toEntity(dto.getAddress()) : null)  // ✅ ADDED
            .build();
}
```

#### 3. Add Validation

**File:** `OrderService.java`

```java
@Transactional
public Order createOrder(Order order, String email) {
    if (order.getAddress() == null) {  // ✅ ADDED
        throw new IllegalArgumentException("Order address is required");
    }
    resolveUser(order, email);
    // ... rest of method
}
```

### Frontend Changes

#### 4. Update DTOs

**File:** `order.dto.ts`

```typescript
export type CreateOrderDto = {
    items: CreateOrderItemDto[];
    address: AddressDto;  // ✅ ADDED
};
```

#### 5. Update Utils

**File:** `cart.utils.ts`

```typescript
export function toCreateOrderDto(items: CartItem[], address: AddressDto): CreateOrderDto | null {
    if (items.length === 0 || !address) {  // ✅ ADDED address check
        return null;
    }

    return {
        items: items.map(item => ({
            productId: item.productId,
            quantity: item.quantity
        })),
        address  // ✅ ADDED
    };
}
```

#### 6. Add Address Form to Cart Page

**File:** `cart-overview-page.component.html`

Added delivery address form with fields:
- Country (required)
- City (required)
- County (required)
- Street Address (required)

**Features:**
- Form validation (all fields required)
- Real-time validation feedback
- Disabled checkout button until address is complete
- Visual feedback for missing fields

**File:** `cart-overview-page.component.ts`

```typescript
readonly addressForm: AddressDto = {
    country: '',
    city: '',
    county: '',
    streetAddress: ''
};

readonly isAddressComplete = computed(() => {
    return (
        this.addressForm.country.trim() !== '' &&
        this.addressForm.city.trim() !== '' &&
        this.addressForm.county.trim() !== '' &&
        this.addressForm.streetAddress.trim() !== ''
    );
});

onCheckout(): void {
    if (this.cartItems().length === 0 || !this.isAddressComplete()) return;

    const payload = toCreateOrderDto(this.cartItems(), this.addressForm);  // ✅ Pass address
    // ... rest of method
}
```

#### 7. Update Cart Summary Component

**File:** `cart-summary.component.ts`

```typescript
export class CartSummaryComponent {
    subtotal = input.required<string>();
    itemCount = input.required<number>();
    isSubmitting = input<boolean>(false);
    isAddressComplete = input<boolean>(false);  // ✅ ADDED
    // ...
}
```

**File:** `cart-summary.component.html`

```html
@if (!isAddressComplete()) {
    <p class="text-sm text-text-muted italic">
        Please fill in delivery address to continue
    </p>
}
<button
    type="button"
    (click)="onCheckout()"
    [disabled]="isSubmitting() || !isAddressComplete()"  <!-- ✅ ADDED address check -->
    class="w-full px-4 py-2 rounded-md bg-primary hover:bg-accent text-primary-foreground font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
>
    Place Order
</button>
```

### Test Updates

#### 8. Update Integration Tests

**File:** `OrderServiceTest.java`

Updated all test methods to include address:

```java
Order order = Order.builder()
        .orderDetails(new HashSet<>(Set.of(detail)))
        .address(Address.builder()  // ✅ ADDED to all tests
                .country("Romania")
                .city("Cluj-Napoca")
                .county("Cluj")
                .streetAddress("Str. Test 123")
                .build())
        .build();
```

Added new test for missing address:

```java
@Test
void createOrder_throwsIllegalArgumentException_whenAddressIsMissing() {
    stockRepository.save(Stock.builder()
            .id(stockId)
            .product(laptop)
            .location(location)
            .quantity(10)
            .build());

    OrderDetail detail = OrderDetail.builder()
            .product(laptop)
            .quantity(3)
            .build();
    Order order = Order.builder()
            .orderDetails(new HashSet<>(Set.of(detail)))
            .build();  // ✅ No address

    assertThatThrownBy(() -> orderService.createOrder(order, user.getEmail()))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessage("Order address is required");
}
```

---

## File Changes Summary

### Backend Files Modified

| File | Change Type | Description |
|------|-------------|-------------|
| `OrderRequestDto.java` | Modified | Added `address` field |
| `AddressMapper.java` | Modified | Added `toEntity()` method |
| `OrderMapper.java` | Modified | Added address mapping in `toEntity()` |
| `OrderService.java` | Modified | Added address validation |
| `OrderServiceTest.java` | Modified | Updated all tests with address, added new test |

### Frontend Files Modified

| File | Change Type | Description |
|------|-------------|-------------|
| `order.dto.ts` | Modified | Added `address` field to `CreateOrderDto` |
| `cart.utils.ts` | Modified | Updated `toCreateOrderDto()` to accept and require address |
| `cart-overview-page.component.html` | Modified | Added address form |
| `cart-overview-page.component.ts` | Modified | Added address form logic and validation |
| `cart-summary.component.ts` | Modified | Added `isAddressComplete` input |
| `cart-summary.component.html` | Modified | Added address validation feedback |

---

## Testing Strategy

### Manual Testing

1. **Happy Path:**
   - Add items to cart
   - Navigate to cart
   - Fill in address form (all fields)
   - Click "Place Order"
   - Verify order created successfully with address

2. **Validation:**
   - Add items to cart
   - Navigate to cart
   - Leave address fields empty
   - Verify "Place Order" button is disabled
   - Verify validation message appears

3. **Partial Address:**
   - Add items to cart
   - Fill only some address fields
   - Verify button remains disabled

### Automated Testing

#### Backend Tests

**File:** `OrderServiceTest.java`

All existing tests updated to include address:
- ✅ `createOrder_succeeds_whenStockIsSufficient` - with address
- ✅ `createOrder_throwsOrderNotProcessableException_whenStockIsInsufficient` - with address
- ✅ `createOrder_succeeds_withMultipleProducts` - with address
- ✅ `createOrder_throwsAndStockUnchanged_whenOneProductUnavailable` - with address

New test added:
- ✅ `createOrder_throwsIllegalArgumentException_whenAddressIsMissing` - validates address requirement

Run tests:
```bash
cd fullstack-onlineshop/onlineshopapi
mvn test -Dtest=OrderServiceTest
```

#### Frontend Tests

**New Test File Created:** `cart.utils.spec.ts`

Comprehensive tests for cart utility functions:
- `buildProductsById()` - map creation and empty array handling
- `calculateCartSubtotal()` - total calculation, missing products, empty cart
- `calculateLineTotal()` - line total calculation, zero quantity, decimal formatting
- `toCreateOrderDto()` - DTO creation with address, null/empty validation

**Updated Test Files:**

**File:** `cart-overview-page.component.spec.ts`
- Updated `onCheckout()` tests to include address validation
- Added new test: `should not proceed when address is incomplete`
- Updated success test to verify address is included in order payload
- Added `address validation` test suite with 4 test cases

**File:** `orders.service.spec.ts`
- Updated all `create()` tests to include address in mock data

Run tests:
```bash
cd fullstack-onlineshop/onlineshopui
npm test
```

---

## Migration Notes

### Database Schema

No database migration required. The `orders` table already has address columns (`country`, `city`, `county`, `street_address`) as part of the `@Embedded` Address type.

### Backward Compatibility

⚠️ **Breaking Change:** Orders without address will now be rejected by the backend.

**Impact:**
- Any existing client code that creates orders must be updated to include address
- Mock data generators must include address

---

## Future Work

### High Priority

1. **Fix Race Condition in Stock Deduction** (see Part 1)
   - Implement pessimistic locking
   - Add concurrency tests
   - Document lock ordering to prevent deadlocks

### Medium Priority

2. **Improve Address UX**
   - Add address autocomplete (Google Places API)
   - Store user addresses for reuse
   - Add "Use billing address" checkbox
   - Add country dropdown with validation

3. **Address Validation**
   - Add server-side address format validation
   - Validate postal codes per country
   - Add address verification API integration

### Low Priority

4. **Order Flow Enhancements**
   - Add separate checkout page (instead of inline in cart)
   - Add order preview before confirmation
   - Add payment method selection
   - Add shipping method selection

---

## Conclusion

This PR successfully implements the address collection feature for order creation, making orders fulfillable. However, the critical race condition bug in stock deduction remains unaddressed and should be prioritized in a follow-up PR.

### What Was Done

✅ Added address input to cart checkout  
✅ Wired frontend address to backend  
✅ Added validation for required address  
✅ Updated all tests to include address  
✅ Documented implementation in PLAN.md

### What Was NOT Done (Intentional)

❌ Race condition fix in stock deduction (requires separate PR with concurrency testing)  
❌ Address UX improvements (autocomplete, saved addresses)  
❌ Advanced validation (format, postal codes)

---

**Document Version:** 1.0  
**Last Updated:** 2026-06-10  
**Author:** Claude Code (Sonnet 4.5)
