"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { Tag, PlusCircle, Trash2 } from 'lucide-react';
import type { OfferScheme } from '@/lib/crm/offers';
import { useProductContext } from '@/hooks/useProductContext';

export function OffersSchemesManager() {
  const { availableProducts, selectedProduct } = useProductContext();
  const { toast } = useToast();

  const [offers, setOffers] = useState<OfferScheme[]>([]);
  const [segmentFilter, setSegmentFilter] = useState<'ALL' | 'B2C' | 'B2B'>('ALL');

  const [product, setProduct] = useState(selectedProduct || 'ET');
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [segment, setSegment] = useState<'B2C' | 'B2B' | 'Both'>('B2C');
  const [planTier, setPlanTier] = useState('');
  const [discountSummary, setDiscountSummary] = useState('');
  const [b2bMinSeats, setB2bMinSeats] = useState('');
  const [validTo, setValidTo] = useState('');
  const [checkoutUrl, setCheckoutUrl] = useState('');
  const [scriptTalkingPoint, setScriptTalkingPoint] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (selectedProduct) setProduct(selectedProduct);
  }, [selectedProduct]);

  const loadOffers = useCallback(async () => {
    try {
      const res = await fetch('/api/offers', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { offers?: OfferScheme[] };
      setOffers(data.offers || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadOffers();
  }, [loadOffers]);

  const handleSaveOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/offers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product,
          code,
          title,
          segment,
          planTier,
          discountSummary,
          b2bMinSeats: segment !== 'B2C' && Number(b2bMinSeats) > 0 ? Number(b2bMinSeats) : null,
          validTo: validTo || null,
          checkoutUrl: checkoutUrl.trim(),
          scriptTalkingPoint: scriptTalkingPoint.trim(),
          active: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save offer');
      setCode('');
      setTitle('');
      setPlanTier('');
      setDiscountSummary('');
      setB2bMinSeats('');
      setValidTo('');
      setCheckoutUrl('');
      setScriptTalkingPoint('');
      await loadOffers();
      toast({
        title: 'Offer & Scheme Saved',
        description: 'Now active across Live Agent Assist, Voice Sales, and Pitch Copilot.',
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: err instanceof Error ? err.message : 'Unable to save offer',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteOffer = async (id: string) => {
    const res = await fetch('/api/offers', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    if (res.ok) {
      await loadOffers();
      toast({ title: 'Custom Offer Removed' });
    }
  };

  const visibleOffers = offers.filter((o) => {
    const prodMatch = !selectedProduct || selectedProduct === 'General' || o.product === selectedProduct;
    const segMatch = segmentFilter === 'ALL' || o.segment === segmentFilter || o.segment === 'Both';
    return prodMatch && segMatch;
  });

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <Card className="lg:col-span-3">
        <CardHeader className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Tag className="h-5 w-5 text-primary shrink-0" />
              Verified Offers &amp; Plans Registry ({visibleOffers.length})
            </CardTitle>
            <CardDescription>
              Live commercial truth injected into Human Agent Copilot, B2B/B2C Voice Assistants, and Rebuttal Cards.
            </CardDescription>
          </div>
          <div className="inline-flex shrink-0 items-center rounded-md border border-border/80 bg-muted/40 p-0.5 gap-0.5 self-start">
            {(['ALL', 'B2C', 'B2B'] as const).map((seg) => (
              <Button
                key={seg}
                size="sm"
                variant={segmentFilter === seg ? 'default' : 'ghost'}
                className="h-7 px-3 text-xs"
                onClick={() => setSegmentFilter(seg)}
              >
                {seg}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="space-y-3 max-h-[560px] overflow-y-auto">
          {visibleOffers.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">
              No verified offers or plans match the current product and segment filter. Add one using the form on the right.
            </p>
          ) : null}
          {visibleOffers.map((o) => (
            <div key={`${o.product}-${o.code}`} className="rounded-lg border p-3 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-sm">{o.title}</span>
                  <Badge variant="outline" className="font-mono text-[10px]">
                    {o.code}
                  </Badge>
                  <Badge variant={o.segment === 'B2B' ? 'default' : 'secondary'} className="text-[10px]">
                    {o.segment}
                  </Badge>
                  {o.b2bMinSeats ? (
                    <Badge variant="outline" className="text-[10px]">
                      {o.b2bMinSeats}+ seats
                    </Badge>
                  ) : null}
                </div>
                {!o.isDefault && (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-destructive"
                    onClick={() => void handleDeleteOffer(o.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                <strong>{o.product}</strong> · {o.planTier || 'Standard Plan'}
                {o.validTo ? ` · Valid till ${o.validTo}` : ''}
              </p>
              <p className="text-xs">{o.discountSummary}</p>
              {o.scriptTalkingPoint && (
                <p className="text-xs text-primary bg-primary/5 rounded px-2 py-1">
                  Script: &ldquo;{o.scriptTalkingPoint}&rdquo;
                </p>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <PlusCircle className="h-4 w-4 text-primary" /> Add / Update Verified Scheme
          </CardTitle>
          <CardDescription>
            Configure B2B corporate slabs or B2C promotional offers with validity windows and checkout links.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleSaveOffer(e)} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Product</Label>
                <Select value={product} onValueChange={setProduct}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {availableProducts
                      .filter((p) => p.name !== 'General')
                      .map((p) => (
                        <SelectItem key={p.name} value={p.name}>
                          {p.displayName}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Segment</Label>
                <Select value={segment} onValueChange={(v) => setSegment(v as typeof segment)}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="B2C">B2C (Individual)</SelectItem>
                    <SelectItem value="B2B">B2B (Corporate)</SelectItem>
                    <SelectItem value="Both">Both B2B & B2C</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Offer Code *</Label>
                <Input
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="e.g., ET-Q4-CORP20"
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Plan Tier</Label>
                <Input
                  value={planTier}
                  onChange={(e) => setPlanTier(e.target.value)}
                  placeholder="e.g., 2-Year / 25+ Seats"
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Scheme Title *</Label>
              <Input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Q4 Corporate Leadership Bundle"
                className="h-8 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Verified Offer / Pricing Summary *</Label>
              <Textarea
                required
                rows={2}
                value={discountSummary}
                onChange={(e) => setDiscountSummary(e.target.value)}
                placeholder="Exact verified scheme terms, bonus months, or slab discount..."
                className="text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Min B2B Seats</Label>
                <Input
                  type="number"
                  min={1}
                  disabled={segment === 'B2C'}
                  value={b2bMinSeats}
                  onChange={(e) => setB2bMinSeats(e.target.value)}
                  placeholder="e.g., 10"
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Valid Until</Label>
                <Input
                  type="date"
                  value={validTo}
                  onChange={(e) => setValidTo(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Verified HTTPS Checkout URL</Label>
              <Input
                type="url"
                value={checkoutUrl}
                onChange={(e) => setCheckoutUrl(e.target.value)}
                placeholder="https://..."
                className="h-8 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Agent Script Talking Point</Label>
              <Textarea
                rows={2}
                value={scriptTalkingPoint}
                onChange={(e) => setScriptTalkingPoint(e.target.value)}
                placeholder="Natural 1-sentence phrasing for agents and Voice AI..."
                className="text-xs"
              />
            </div>

            <Button type="submit" className="w-full h-8 text-xs" disabled={saving}>
              {saving ? 'Saving...' : 'Save Verified Scheme'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
