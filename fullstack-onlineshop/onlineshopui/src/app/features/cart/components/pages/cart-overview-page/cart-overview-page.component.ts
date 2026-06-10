import {
    ChangeDetectionStrategy,
    Component,
    OnInit,
    computed,
    inject,
    signal
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { take } from 'rxjs';
import { CartService } from '../../../services/cart.service';
import { ProductService } from '../../../../products/services/product.service';
import { OrdersService } from '../../../../orders/services/orders.service';
import { SpinnerComponent } from '../../../../../clib/components/spinner/spinner.component';
import { CartItemRowComponent } from '../../views/cart-item-row/cart-item-row.component';
import { CartSummaryComponent } from '../../views/cart-summary/cart-summary.component';
import { AppNavRoutes } from '../../../../../core/config/constants/navigation.constants';
import { NotificationsService } from '../../../../../core/services/notifications.service';
import { AddressDto } from '../../../../../core/types/dtos/location.dto';
import {
    buildProductsById,
    calculateCartSubtotal,
    toCreateOrderDto
} from '../../../utils/cart.utils';

@Component({
    selector: 'app-cart-overview-page',
    imports: [SpinnerComponent, CartItemRowComponent, CartSummaryComponent, RouterLink, ReactiveFormsModule],
    templateUrl: './cart-overview-page.component.html',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class CartOverviewPageComponent implements OnInit {
    private readonly cartService = inject(CartService);
    private readonly productService = inject(ProductService);
    private readonly ordersService = inject(OrdersService);
    private readonly router = inject(Router);
    private readonly notificationsService = inject(NotificationsService);
    private readonly fb = inject(FormBuilder);

    readonly cartItems = this.cartService.items;
    readonly products = this.productService.products;
    readonly loading = this.productService.loading;
    readonly error = this.productService.error;
    readonly isSubmitting = signal(false);
    readonly productsLink = [
        '/',
        AppNavRoutes.Products.root,
        AppNavRoutes.Products.features.overview
    ];

    readonly productsById = computed(() => buildProductsById(this.products()));

    readonly subtotal = computed(() =>
        calculateCartSubtotal(this.cartItems(), this.productsById())
    );

    readonly itemCount = this.cartService.totalItems;

    readonly addressForm: FormGroup = this.fb.group({
        country: ['', [Validators.required]],
        city: ['', [Validators.required]],
        county: ['', [Validators.required]],
        streetAddress: ['', [Validators.required]]
    });

    private readonly addressValue = signal(this.addressForm.value);

    readonly isAddressComplete = computed(() => {
        const v = this.addressValue();
        return this.addressForm.valid &&
               v.country?.trim() !== '' &&
               v.city?.trim() !== '' &&
               v.county?.trim() !== '' &&
               v.streetAddress?.trim() !== '';
    });

    constructor() {
        this.addressForm.valueChanges
            .pipe(takeUntilDestroyed())
            .subscribe(v => this.addressValue.set(v));
    }

    ngOnInit(): void {
        this.productService.loadAll().pipe(take(1)).subscribe();
    }

    onQuantityChange(productId: string, quantity: number): void {
        this.cartService.updateQuantity(productId, quantity);
    }

    onRemoveItem(productId: string): void {
        this.cartService.removeItem(productId);
    }

    onClearCart(): void {
        this.cartService.clear();
    }

    onCheckout(): void {
        if (this.cartItems().length === 0 || !this.isAddressComplete()) return;

        const payload = toCreateOrderDto(this.cartItems(), this.addressForm.value as AddressDto);
        if (!payload) return;

        this.isSubmitting.set(true);
        this.addressForm.disable();
        this.ordersService
            .create(payload)
            .pipe(take(1))
            .subscribe({
                next: () => {
                    this.isSubmitting.set(false);
                    this.addressForm.enable();
                    this.cartService.clear();
                    this.notificationsService.notifySuccess({
                        title: 'Order placed',
                        message: 'Your order is being processed.'
                    });
                    this.router.navigate([
                        '/',
                        AppNavRoutes.Orders.root,
                        AppNavRoutes.Orders.features.overview
                    ]);
                },
                error: err => {
                    console.error('Failed to create order:', err);
                    this.notificationsService.notifyError({
                        title: 'Order failed',
                        message: 'Please try again in a moment.'
                    });
                    this.isSubmitting.set(false);
                    this.addressForm.enable();
                }
            });
    }

    retry(): void {
        this.productService.loadAll().pipe(take(1)).subscribe();
    }
}
