"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useProductContext } from "@/hooks/useProductContext";
import { MessageSquarePlus, Sparkles } from "lucide-react";
import React, { useEffect, useMemo } from "react";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";

const FormSchema = z.object({
  product: z.string().min(1, "Product must be selected."),
  rebuttalMode: z.enum(["standard", "cross-sell", "retention", "price-objection"]).default("standard"),
  crossSellProduct: z.string().optional(),
  objection: z
    .string()
    .min(5, { message: "Objection must be at least 5 characters." })
    .max(500, { message: "Objection must be at most 500 characters." }),
});

export type RebuttalFormValues = z.infer<typeof FormSchema>;

interface RebuttalFormProps {
  onSubmit: (data: RebuttalFormValues) => Promise<void>;
  isLoading: boolean;
}

const defaultObjections = [
  "It's too expensive for me right now.",
  "I don't have time to use it.",
  "I get enough news for free already.",
  "I'll think about it and get back to you.",
  "Can you send me the details on WhatsApp?",
  "I tried it before and didn't find it useful.",
];

const crossSellObjections = [
  "I already subscribe to your main product, why do I need another one?",
  "I don't have time for Yoga or another wellness program right now.",
  "Is this cross-sell included in my existing membership?",
  "I'm not sure how this complements what I already pay for.",
];

export function RebuttalForm({ onSubmit, isLoading }: RebuttalFormProps) {
  const { availableProducts, selectedProduct, getProductByName } = useProductContext();

  const form = useForm<RebuttalFormValues>({
    resolver: zodResolver(FormSchema),
    defaultValues: {
      objection: "",
      product: selectedProduct || "",
      rebuttalMode: "standard",
      crossSellProduct: "",
    },
  });

  useEffect(() => {
    if (selectedProduct && !form.getValues("product")) {
      form.setValue("product", selectedProduct);
    }
  }, [selectedProduct, form]);

  const activeProduct = form.watch("product");
  const mode = form.watch("rebuttalMode");
  const productObj = useMemo(
    () => (activeProduct ? getProductByName(activeProduct) : undefined),
    [activeProduct, getProductByName]
  );

  const handleSubmit = (data: RebuttalFormValues) => {
    onSubmit(data);
  };

  const handleSetObjection = (objectionText: string) => {
    form.setValue("objection", objectionText, { shouldValidate: true });
  };

  return (
    <Card className="w-full max-w-lg shadow-lg">
      <CardHeader>
        <CardTitle className="text-xl">Generate Rebuttal</CardTitle>
        <CardDescription>
          Handle standard, price, retention, or cross-sell objections grounded in the selected product&apos;s Knowledge Base.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="product"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      Product <span className="text-destructive">*</span>
                    </FormLabel>
                    <Select onValueChange={field.onChange} value={field.value || ""}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select product" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {availableProducts.map((p) => (
                          <SelectItem key={p.name} value={p.name}>
                            {p.displayName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="rebuttalMode"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Rebuttal Scenario</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="standard">Standard Objection</SelectItem>
                        <SelectItem value="cross-sell">Cross-Sell Objection</SelectItem>
                        <SelectItem value="retention">Renewal / Retention</SelectItem>
                        <SelectItem value="price-objection">Price / Value Pushback</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {mode === "cross-sell" && (
              <FormField
                control={form.control}
                name="crossSellProduct"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-primary" /> Cross-Sell Target Product
                    </FormLabel>
                    <Select onValueChange={field.onChange} value={field.value || ""}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select complementary product" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {productObj?.crossSellTargets?.map((t) => (
                          <SelectItem key={t.targetProduct} value={t.targetProduct}>
                            {t.targetProduct} — {t.useCase}
                          </SelectItem>
                        ))}
                        {availableProducts
                          .filter(
                            (p) =>
                              p.name !== activeProduct &&
                              !productObj?.crossSellTargets?.some((t) => t.targetProduct === p.name)
                          )
                          .map((p) => (
                            <SelectItem key={p.name} value={p.name}>
                              {p.displayName}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <FormField
              control={form.control}
              name="objection"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    Customer Objection <span className="text-destructive">*</span>
                  </FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="e.g., 'It's too expensive for me right now.'"
                      className="resize-none"
                      rows={3}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="space-y-2">
              <FormLabel className="text-xs text-muted-foreground">
                {mode === "cross-sell" ? "Cross-Sell Objection Presets:" : "Quick Start with Common Objections:"}
              </FormLabel>
              <div className="flex flex-wrap gap-2">
                {(mode === "cross-sell" ? crossSellObjections : defaultObjections).map((obj, index) => (
                  <Button
                    key={index}
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleSetObjection(obj)}
                    className="text-xs text-left h-auto py-1.5 whitespace-normal"
                  >
                    <MessageSquarePlus className="mr-1.5 h-3.5 w-3.5 shrink-0" /> {obj}
                  </Button>
                ))}
              </div>
            </div>

            <Button type="submit" className="w-full" disabled={isLoading || !activeProduct}>
              {isLoading ? "Generating..." : "Get Rebuttal"}
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
