import { describe, it, expect } from 'vitest';
import { buildProductsById, calculateCartSubtotal, calculateLineTotal, toCreateOrderDto } from './cart.utils';
import { ProductDto } from '../../../core/types/dtos/product.dto';
import { CartItem } from '../types/cart-item.type';
import { AddressDto } from '../../../core/types/dtos/location.dto';

describe('cart.utils', () => {
    describe('buildProductsById', () => {
        it('should create a map from products array', () => {
            const products: ProductDto[] = [
                {
                    id: '1',
                    name: 'Product 1',
                    price: 10.0,
                    weight: 1.0,
                    description: 'Description 1',
                    imageUrl: 'image1.jpg',
                    category: { id: 'cat1', name: 'Category 1', description: 'Category 1 desc' }
                },
                {
                    id: '2',
                    name: 'Product 2',
                    price: 20.0,
                    weight: 2.0,
                    description: 'Description 2',
                    imageUrl: 'image2.jpg',
                    category: { id: 'cat2', name: 'Category 2', description: 'Category 2 desc' }
                }
            ];

            const result = buildProductsById(products);

            expect(result.size).toBe(2);
            expect(result.get('1')).toEqual(products[0]);
            expect(result.get('2')).toEqual(products[1]);
        });

        it('should handle empty array', () => {
            const result = buildProductsById([]);
            expect(result.size).toBe(0);
        });
    });

    describe('calculateCartSubtotal', () => {
        it('should calculate total for items in cart', () => {
            const items: CartItem[] = [
                { productId: '1', quantity: 2 },
                { productId: '2', quantity: 1 }
            ];

            const productsById = new Map<string, ProductDto>([
                [
                    '1',
                    {
                        id: '1',
                        name: 'Product 1',
                        price: 10.5,
                        weight: 1.0,
                        description: 'Description 1',
                        imageUrl: 'image1.jpg',
                        category: { id: 'cat1', name: 'Category 1', description: 'Category 1 desc' }
                    }
                ],
                [
                    '2',
                    {
                        id: '2',
                        name: 'Product 2',
                        price: 25.0,
                        weight: 2.0,
                        description: 'Description 2',
                        imageUrl: 'image2.jpg',
                        category: { id: 'cat2', name: 'Category 2', description: 'Category 2 desc' }
                    }
                ]
            ]);

            const result = calculateCartSubtotal(items, productsById);

            expect(result).toBe('46.00'); // (10.5 * 2) + (25.0 * 1) = 46.00
        });

        it('should handle missing products', () => {
            const items: CartItem[] = [
                { productId: '1', quantity: 2 },
                { productId: '999', quantity: 1 } // Product not in map
            ];

            const productsById = new Map<string, ProductDto>([
                [
                    '1',
                    {
                        id: '1',
                        name: 'Product 1',
                        price: 10.0,
                        weight: 1.0,
                        description: 'Description 1',
                        imageUrl: 'image1.jpg',
                        category: { id: 'cat1', name: 'Category 1', description: 'Category 1 desc' }
                    }
                ]
            ]);

            const result = calculateCartSubtotal(items, productsById);

            expect(result).toBe('20.00'); // Only counts product 1
        });

        it('should return 0.00 for empty cart', () => {
            const result = calculateCartSubtotal([], new Map());
            expect(result).toBe('0.00');
        });
    });

    describe('calculateLineTotal', () => {
        it('should calculate line total correctly', () => {
            expect(calculateLineTotal(3, 10.5)).toBe('31.50');
        });

        it('should handle zero quantity', () => {
            expect(calculateLineTotal(0, 10.0)).toBe('0.00');
        });

        it('should format to 2 decimal places', () => {
            expect(calculateLineTotal(3, 10.333)).toBe('31.00');
        });
    });

    describe('toCreateOrderDto', () => {
        const validAddress: AddressDto = {
            country: 'Romania',
            city: 'Cluj-Napoca',
            county: 'Cluj',
            streetAddress: 'Str. Test 123'
        };

        it('should create order DTO with items and address', () => {
            const items: CartItem[] = [
                { productId: '1', quantity: 2 },
                { productId: '2', quantity: 1 }
            ];

            const result = toCreateOrderDto(items, validAddress);

            expect(result).toEqual({
                items: [
                    { productId: '1', quantity: 2 },
                    { productId: '2', quantity: 1 }
                ],
                address: validAddress
            });
        });

        it('should return null when items array is empty', () => {
            const result = toCreateOrderDto([], validAddress);
            expect(result).toBeNull();
        });

        it('should return null when address is missing', () => {
            const items: CartItem[] = [{ productId: '1', quantity: 2 }];
            const result = toCreateOrderDto(items, null as any);
            expect(result).toBeNull();
        });

        it('should return null when address is undefined', () => {
            const items: CartItem[] = [{ productId: '1', quantity: 2 }];
            const result = toCreateOrderDto(items, undefined as any);
            expect(result).toBeNull();
        });

        it('should return null when both items and address are missing', () => {
            const result = toCreateOrderDto([], null as any);
            expect(result).toBeNull();
        });
    });
});
