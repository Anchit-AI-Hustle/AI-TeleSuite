"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { guardedFetch } from '@/lib/client-rate-limit';
import { useLocalStorage } from './use-local-storage';
import { ProductObject } from '@/types';
import { useToast } from './use-toast';
import {
  DEFAULT_PRODUCTS,
  DEFAULT_PRODUCT_NAMES,
  GENERAL_COHORTS,
  mergeWithDefaultProducts,
} from '@/lib/products/catalog';

const AVAILABLE_PRODUCTS_KEY = 'aiTeleSuiteAvailableProducts_v3';
const SELECTED_PRODUCT_KEY = 'aiTeleSuiteSelectedProduct_v1';

interface ProductContextType {
  availableProducts: ProductObject[];
  addProduct: (product: Omit<ProductObject, 'name'>) => boolean;
  editProduct: (originalName: string, updatedProduct: Omit<ProductObject, 'name'>) => boolean;
  deleteProduct: (nameToDelete: string) => boolean;
  getProductByName: (name: string) => ProductObject | undefined;
  selectedProduct?: string;
  setSelectedProduct: React.Dispatch<React.SetStateAction<string | undefined>>;
  isDbSynced: boolean;
  isProductsLoaded: boolean;
}

const ProductContext = createContext<ProductContextType | undefined>(undefined);

export const ProductProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { toast } = useToast();

  const [storedProducts, setStoredProducts] = useLocalStorage<ProductObject[]>(
    AVAILABLE_PRODUCTS_KEY,
    DEFAULT_PRODUCTS
  );
  const [selectedProduct, setSelectedProduct] = useState<string | undefined>(() => {
    if (typeof window !== 'undefined') {
      return window.localStorage.getItem(SELECTED_PRODUCT_KEY) || undefined;
    }
    return undefined;
  });
  const [isDbSynced, setIsDbSynced] = useState(false);
  const [isProductsLoaded, setIsProductsLoaded] = useState(false);

  // Persist selected product across reloads
  useEffect(() => {
    if (typeof window !== 'undefined' && selectedProduct) {
      window.localStorage.setItem(SELECTED_PRODUCT_KEY, selectedProduct);
    }
  }, [selectedProduct]);

  // Ensure default verticals & new intelligence fields are merged into local state
  useEffect(() => {
    const merged = mergeWithDefaultProducts(storedProducts);
    const changed = JSON.stringify(merged) !== JSON.stringify(storedProducts);
    if (changed) {
      setStoredProducts(merged);
    }
  }, [storedProducts, setStoredProducts]);

  // Hydrate from Postgres /api/products when authenticated
  useEffect(() => {
    let active = true;
    guardedFetch('/api/products', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) return null;
        return res.json() as Promise<{ products?: ProductObject[] }>;
      })
      .then((data) => {
        if (!active || !data?.products?.length) return;
        setStoredProducts(mergeWithDefaultProducts(data.products));
        setIsDbSynced(true);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setIsProductsLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [setStoredProducts]);

  const syncProductToDb = useCallback((product: ProductObject) => {
    void fetch('/api/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(product),
    }).catch(() => undefined);
  }, []);

  const addProduct = useCallback(
    (product: Omit<ProductObject, 'name'>): boolean => {
      if (!product.displayName || !product.displayName.trim()) {
        toast({
          variant: 'destructive',
          title: 'Invalid Name',
          description: 'Display name cannot be empty.',
        });
        return false;
      }
      const newNameKey = product.displayName.trim().toLowerCase().replace(/\s+/g, '-');

      if (storedProducts.some((p) => p.name.toLowerCase() === newNameKey)) {
        toast({
          variant: 'destructive',
          title: 'Product Exists',
          description: 'A product with a similar name already exists, please choose a different name.',
        });
        return false;
      }
      const newProduct: ProductObject = {
        ...product,
        customerCohorts: product.customerCohorts?.length
          ? product.customerCohorts
          : [...GENERAL_COHORTS],
        name: newNameKey,
      };
      const newProductList = [...storedProducts, newProduct];
      setStoredProducts(newProductList);
      syncProductToDb(newProduct);
      toast({ title: 'Product Added', description: `"${product.displayName}" has been added.` });
      return true;
    },
    [storedProducts, setStoredProducts, syncProductToDb, toast]
  );

  const editProduct = useCallback(
    (originalName: string, updatedProductData: Omit<ProductObject, 'name'>): boolean => {
      if (!updatedProductData.displayName.trim()) {
        toast({
          variant: 'destructive',
          title: 'Invalid Name',
          description: 'Display name cannot be empty.',
        });
        return false;
      }

      let updatedObj: ProductObject | undefined;
      setStoredProducts((prev) =>
        prev.map((p) => {
          if (p.name !== originalName) return p;
          updatedObj = {
            ...p,
            ...updatedProductData,
            customerCohorts: updatedProductData.customerCohorts?.length
              ? updatedProductData.customerCohorts
              : [...GENERAL_COHORTS],
          };
          return updatedObj;
        })
      );

      if (updatedObj) syncProductToDb(updatedObj);
      toast({
        title: 'Product Updated',
        description: `"${updatedProductData.displayName}" has been updated.`,
      });
      return true;
    },
    [setStoredProducts, syncProductToDb, toast]
  );

  const deleteProduct = useCallback(
    (nameToDelete: string): boolean => {
      if (DEFAULT_PRODUCT_NAMES.includes(nameToDelete)) {
        toast({
          variant: 'destructive',
          title: 'Action Forbidden',
          description: 'Default products cannot be deleted.',
        });
        return false;
      }
      setStoredProducts((prev) => prev.filter((p) => p.name !== nameToDelete));
      void fetch('/api/products', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: nameToDelete }),
      }).catch(() => undefined);
      toast({ title: 'Product Deleted', description: 'A product has been removed.' });
      return true;
    },
    [setStoredProducts, toast]
  );

  const getProductByName = useCallback(
    (name: string) => {
      return storedProducts.find((p) => p.name === name);
    },
    [storedProducts]
  );

  const sortedAvailableProducts = useMemo(() => {
    const generalProduct = storedProducts.find((p) => p.name === 'General');
    const otherProducts = storedProducts
      .filter((p) => p.name !== 'General')
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
    if (generalProduct) {
      return [...otherProducts, generalProduct];
    }
    return otherProducts;
  }, [storedProducts]);

  useEffect(() => {
    if (selectedProduct && !sortedAvailableProducts.some((p) => p.name === selectedProduct)) {
      setSelectedProduct(sortedAvailableProducts[0]?.name);
    } else if (!selectedProduct && sortedAvailableProducts.length > 0) {
      setSelectedProduct(sortedAvailableProducts[0].name);
    }
  }, [sortedAvailableProducts, selectedProduct]);

  const value = {
    availableProducts: sortedAvailableProducts,
    addProduct,
    editProduct,
    deleteProduct,
    getProductByName,
    selectedProduct,
    setSelectedProduct,
    isDbSynced,
    isProductsLoaded,
  };

  return <ProductContext.Provider value={value}>{children}</ProductContext.Provider>;
};

export const useProductContext = (): ProductContextType => {
  const context = useContext(ProductContext);
  if (context === undefined) {
    throw new Error('useProductContext must be used within a ProductProvider');
  }
  return context;
};
