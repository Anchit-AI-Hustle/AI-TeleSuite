"use client";

import React, { useState } from 'react';
import { useProductContext } from '@/hooks/useProductContext';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  SelectGroup,
  SelectLabel,
} from '@/components/ui/select';
import { PlusCircle, Layers } from 'lucide-react';
import { slugifyProductName } from '@/lib/products/catalog';

export function ProductSelector() {
  const { availableProducts, selectedProduct, setSelectedProduct, addProduct, getProductByName } =
    useProductContext();
  const [isAddProductDialogOpen, setIsAddProductDialogOpen] = useState(false);
  const [newProductName, setNewProductName] = useState('');
  const [newProductVertical, setNewProductVertical] = useState('');
  const [newProductDescription, setNewProductDescription] = useState('');

  const activeProduct = selectedProduct ? getProductByName(selectedProduct) : undefined;

  const handleAddNewProduct = () => {
    const trimmedName = newProductName.trim();
    if (
      addProduct({
        displayName: trimmedName,
        vertical: newProductVertical.trim() || 'Custom Vertical',
        description: newProductDescription.trim(),
      })
    ) {
      const newKey = slugifyProductName(trimmedName);
      setSelectedProduct(newKey);
      setNewProductName('');
      setNewProductVertical('');
      setNewProductDescription('');
      setIsAddProductDialogOpen(false);
    }
  };

  const handleSelectChange = (value: string) => {
    if (value === 'add_new_product') {
      setIsAddProductDialogOpen(true);
    } else {
      setSelectedProduct(value);
    }
  };

  return (
    <>
      <div className="w-full space-y-1">
        <div className="flex items-center justify-between px-0.5">
          <span className="text-[10px] font-medium uppercase tracking-wider text-sidebar-foreground/60 flex items-center gap-1">
            <Layers className="h-3 w-3" />
            Active Brand / Product
          </span>
          {activeProduct?.vertical && (
            <span className="text-[10px] text-primary truncate max-w-[110px]" title={activeProduct.vertical}>
              {activeProduct.vertical}
            </span>
          )}
        </div>
        <Select value={selectedProduct} onValueChange={handleSelectChange}>
          <SelectTrigger
            aria-label="Select active brand or product"
            className="h-8 text-xs bg-sidebar-background border-sidebar-border focus:border-primary focus:ring-primary [&>span]:truncate"
          >
            <SelectValue placeholder="Select a Product">
              {activeProduct?.displayName || 'Select a Product'}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectLabel className="text-[11px] text-muted-foreground">
                Business Verticals & Brands
              </SelectLabel>
              {availableProducts.map((p) => (
                <SelectItem key={p.name} value={p.name}>
                  <div className="flex items-center justify-between gap-2 w-full">
                    <span>{p.displayName}</span>
                    {p.vertical && (
                      <span className="text-[10px] text-muted-foreground">· {p.vertical}</span>
                    )}
                  </div>
                </SelectItem>
              ))}
            </SelectGroup>
            <SelectItem value="add_new_product" className="text-primary hover:text-primary focus:text-primary">
              <div className="flex items-center">
                <PlusCircle className="mr-2 h-4 w-4" /> Add New Product...
              </div>
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Dialog open={isAddProductDialogOpen} onOpenChange={setIsAddProductDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add New Brand / Product</DialogTitle>
            <DialogDescription>
              Create a new product vertical. It syncs to the database and becomes available across CRM, Copilot, and Lifecycle Studio.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="new-product-name" className="text-right">
                Name
              </Label>
              <Input
                id="new-product-name"
                value={newProductName}
                onChange={(e) => setNewProductName(e.target.value)}
                className="col-span-3"
                placeholder="e.g., Times Prime"
              />
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="new-product-vertical" className="text-right">
                Vertical
              </Label>
              <Input
                id="new-product-vertical"
                value={newProductVertical}
                onChange={(e) => setNewProductVertical(e.target.value)}
                className="col-span-3"
                placeholder="e.g., Lifestyle Membership"
              />
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="new-product-desc" className="text-right">
                Description
              </Label>
              <Input
                id="new-product-desc"
                value={newProductDescription}
                onChange={(e) => setNewProductDescription(e.target.value)}
                className="col-span-3"
                placeholder="(Optional) A short description."
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setIsAddProductDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" onClick={handleAddNewProduct}>
              Add Product
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
