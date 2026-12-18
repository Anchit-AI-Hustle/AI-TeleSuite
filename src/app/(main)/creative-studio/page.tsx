"use client";

import React, { useState, useEffect, useRef } from 'react';
import { PageHeader } from '@/components/layout/page-header';
import { useProductContext } from '@/hooks/useProductContext';
import { useKnowledgeBase } from '@/hooks/use-knowledge-base';
import { buildProductKnowledgeBaseContext } from '@/lib/knowledge-base-context';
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
import { Sparkles, Download, Code, CheckCircle, AlertTriangle, Palette, Loader2 } from 'lucide-react';

interface CreativeCopy {
  headline: string;
  subject?: string;
  subheadline: string;
  bulletPoints: string[];
  ctaText: string;
  preheader: string;
  emailBody: string;
  missingFacts: string[];
  primaryText?: string;
  longFormCopy?: string;
  caption?: string;
  hashtags?: string[];
  script?: string;
  sections?: Array<{heading:string;body:string;assetType?:string;channel?:string;subject?:string;preheader?:string;ctaText?:string;timing?:string;objective?:string;imagePrompt?:string;altText?:string;visualDirection?:string;speakerNotes?:string}>;
  variants?: Array<{label:string;copy:string;imagePrompt?:string;rationale?:string;audienceAngle?:string}>;
  imagePrompt?: string;
  seoTitle?: string;
  metaDescription?: string;
  keywords?: string[];
  altText?: string;
  productionNotes?: string[];
  channelReview?: {version?:string;channel?:string;blocking?:string[];warnings?:string[];sms?:unknown};
  crossSellProduct?: string;
  crossSellName?: string;
  destinationUrl?: string;
  generationContext?: {primaryColor?:string;accentColor?:string;purpose?:string;funnelStage?:string;audience?:string;campaignName?:string;platform?:string;brief?:string};
}

interface CreativeAsset {
  id: string;
  product: string;
  template_type: string;
  channel: string;
  title: string;
  copy_json: CreativeCopy;
  html_content: string;
  status: string;
  created_at: string;
}

const ASSET_TYPE_OPTIONS: Array<[string,string]> = [
  ['whatsapp_card','WhatsApp message / template'],['email_hero','Email campaign / newsletter'],
  ['social_post','Organic social post'],['social_carousel','Social carousel / multi-card'],['paid_ad','Paid advertising creative'],
  ['landing_page','Landing page / website copy'],['blog_article','Blog / long-form article'],['seo_content','SEO content / pillar page'],
  ['video_script','Video / explainer script'],['reel_script','Reel / short-form video script'],['youtube_script','YouTube video package'],
  ['sales_call_script','Telecalling / sales script'],['objection_playbook','Objection-handling playbook'],
  ['push_notification','Push notification'],['in_app_message','In-app message / onboarding'],['product_comparison','Product / plan comparison'],
  ['renewal_reminder','Renewal / retention communication'],['brochure','Brochure / one-pager'],['flyer','Flyer / event collateral'],
  ['poster','Poster / campaign graphic'],['press_release','Press release'],['product_description','Product / catalogue description'],
  ['campaign_pack','Integrated campaign pack'],['brand_story','Brand story / positioning'],['case_study','Case study / customer story'],
  ['webinar_invite','Webinar / event invitation'],['newsletter','Editorial newsletter'],['lead_magnet','Guide / checklist / lead magnet'],
  ['faq_article','Customer FAQ'],['knowledge_article','Help-centre / knowledge article'],['email_sequence','Multi-email sequence'],
  ['drip_campaign','Drip / nurture campaign'],['welcome_series','Welcome / onboarding series'],['abandoned_cart','Checkout / cart recovery'],
  ['customer_support_reply','Customer support response'],['sales_enablement_kit','Sales enablement kit'],['agent_coaching','Agent coaching / QA feedback'],
  ['release_notes','Product release notes'],['survey_invite','Survey invitation'],['feedback_request','Customer feedback request'],
  ['testimonial_request','Testimonial / review request'],['referral_program','Referral programme campaign'],['logo_concept','Logo / mark concepts'],
  ['brand_identity_kit','Brand identity kit'],['moodboard','Creative moodboard'],['product_hero_image','Product hero image brief'],
  ['product_image_set','Product gallery image set'],['thumbnail','Video / campaign thumbnail'],['event_banner','Event banner'],
  ['infographic','Infographic'],['data_visualization','Data visualization brief'],['presentation_deck','Presentation / slide deck'],
  ['media_kit','Media kit'],['press_kit','Press kit'],
];
const CHANNEL_OPTIONS: Array<[string,string]> = [
  ['whatsapp','WhatsApp'],['email','Email'],['sms','SMS'],['instagram','Instagram'],['facebook','Facebook'],
  ['linkedin','LinkedIn'],['x','X'],['youtube','YouTube'],['google_ads','Google Ads'],['meta_ads','Meta Ads'],
  ['website','Website / landing page'],['blog','Blog / SEO'],['push','Push notification'],['in_app','In-app'],
  ['sales_call','Telecalling'],['video','Video'],['print','Print'],['internal','Internal / multi-channel'],
];
const OBJECTIVE_OPTIONS: Array<[string,string]> = [
  ['awareness','Brand awareness'],['acquisition','Lead acquisition'],['consideration','Education & consideration'],
  ['conversion','Conversion / purchase'],['onboarding','Onboarding'],['activation','Activation'],['engagement','Engagement'],
  ['retention','Retention'],['renewal','Renewal'],['cross_sell','Cross-sell / upsell'],['win_back','Win-back'],
  ['referral','Referral / advocacy'],['support','Customer support'],['education','Education'],['launch','Product / campaign launch'],
  ['announcement','Announcement'],['thought_leadership','Thought leadership'],['recap','Call recap'],['payment','Payment assistance'],
  ['benefits','Benefits / objection resolution'],['callback','Callback confirmation'],['comparison','Plan comparison'],
];
const FUNNEL_STAGES: Array<[string,string]> = [
  ['awareness','Awareness'],['acquisition','Acquisition'],['consideration','Consideration'],['conversion','Conversion'],
  ['onboarding','Onboarding'],['activation','Activation'],['engagement','Engagement'],['retention','Retention'],
  ['renewal','Renewal'],['cross_sell','Cross-sell'],['win_back','Win-back'],['referral','Referral / advocacy'],
  ['support','Support'],['education','Education'],['advocacy','Advocacy'],
];
const DEFAULT_CHANNEL_BY_ASSET: Record<string,string> = {
  whatsapp_card:'whatsapp',email_hero:'email',social_post:'instagram',social_carousel:'instagram',paid_ad:'meta_ads',
  landing_page:'website',blog_article:'blog',seo_content:'blog',video_script:'video',reel_script:'instagram',
  youtube_script:'youtube',sales_call_script:'sales_call',objection_playbook:'sales_call',push_notification:'push',
  in_app_message:'in_app',product_comparison:'website',renewal_reminder:'email',brochure:'print',flyer:'print',
  poster:'print',press_release:'website',product_description:'website',campaign_pack:'internal',brand_story:'website',
  case_study:'website',webinar_invite:'email',newsletter:'email',lead_magnet:'website',faq_article:'website',knowledge_article:'website',email_sequence:'email',drip_campaign:'internal',welcome_series:'email',abandoned_cart:'email',customer_support_reply:'email',sales_enablement_kit:'internal',agent_coaching:'internal',release_notes:'website',survey_invite:'email',feedback_request:'email',testimonial_request:'email',referral_program:'email',logo_concept:'internal',brand_identity_kit:'internal',moodboard:'internal',product_hero_image:'website',product_image_set:'website',thumbnail:'youtube',event_banner:'print',infographic:'internal',data_visualization:'internal',presentation_deck:'internal',media_kit:'internal',press_kit:'internal',
};

export default function CreativeStudioPage() {
  const { selectedProduct, getProductByName, availableProducts } = useProductContext();
  const { files: kbFiles } = useKnowledgeBase();
  const { toast } = useToast();

  const activeProduct = getProductByName(selectedProduct || availableProducts[0]?.name || 'ET');

  const [templateType, setTemplateType] = useState('whatsapp_card');
  const [channel, setChannel] = useState('whatsapp');
  const [goal, setGoal] = useState('Create useful, accurate product communication for the selected audience');
  const [purpose,setPurpose]=useState('awareness');
  const [funnelStage,setFunnelStage]=useState('awareness');
  const [audience,setAudience]=useState('All eligible audiences');
  const [campaignName,setCampaignName]=useState('');
  const [brief,setBrief]=useState('');
  const [platform,setPlatform]=useState('');
  const [conversation,setConversation]=useState('');
  const [language,setLanguage]=useState('English');
  const [approvedUrl,setApprovedUrl]=useState('');
  const [leadId,setLeadId]=useState('');
  const [leads,setLeads]=useState<Array<{id:string;name:string;product:string;notes?:string;consent:boolean;details?:{cohort?:string;profession?:string;designation?:string;industry?:string;customerType?:string}}>>([]);
  useEffect(()=>{let active=true;fetch('/api/revenue-crm',{cache:'no-store'}).then(async r=>{if(r.ok){const b=await r.json();if(active)setLeads(Array.isArray(b.leads)?b.leads:[])}}).catch(()=>{});return()=>{active=false}},[]);
  const [crossSellProduct, setCrossSellProduct] = useState<string>('none');
  const [approvedFacts, setApprovedFacts] = useState('');
  const targetProduct = availableProducts.find(p=>p.name===crossSellProduct);
  const hasTargetFacts = !!targetProduct && (!!targetProduct.approvedBenefits?.some(b=>b.trim()) || kbFiles.some(f=>f.product===targetProduct.name && f.textContent?.trim()));
  const targetFacts = targetProduct && hasTargetFacts ? [ ...(targetProduct.approvedBenefits||[]), buildProductKnowledgeBaseContext(kbFiles,targetProduct,{maxLength:10000}) ].filter(Boolean).join('\n') : '';
  const [isGenerating, setIsGenerating] = useState(false);
  const [assets, setAssets] = useState<CreativeAsset[]>([]);
  const [selectedAsset, setSelectedAsset] = useState<CreativeAsset | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(()=>{setLeadId('');setConversation('');setApprovedUrl('');setCrossSellProduct('none');setSelectedAsset(null);setCampaignName('');setBrief('');setAudience('All eligible audiences')},[selectedProduct]);

  const loadAssets = async () => {
    try {
      const res = await fetch('/api/creative-studio', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { assets?: CreativeAsset[] };
      if (data.assets) {
        setAssets(data.assets);
        
      }
    } catch {
      // Ignore unauthenticated/offline
    }
  };

  useEffect(() => {
    void loadAssets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (activeProduct) {
      const ctx = buildProductKnowledgeBaseContext(kbFiles, activeProduct, { maxLength: 15000 });
      const benefits = activeProduct.approvedBenefits?.length
        ? `Approved Benefits:\n- ${activeProduct.approvedBenefits.join('\n- ')}\n\n`
        : '';
      const description = activeProduct.description ? `Product description (verify claims against approved source):\n${activeProduct.description}\n\n` : '';
      const cohorts = activeProduct.customerCohorts?.length ? `Configured customer cohorts:\n- ${activeProduct.customerCohorts.join('\n- ')}\n\n` : '';
      const plans = activeProduct.salesPlans?.length ? `Configured plans:\n- ${activeProduct.salesPlans.join('\n- ')}\n\n` : '';
      const specialPlans = activeProduct.specialPlanConfigurations?.length ? `Special plan configurations:\n- ${activeProduct.specialPlanConfigurations.join('\n- ')}\n\n` : '';
      const offers = activeProduct.eligibleOffers?.length ? `Configured offer rules (eligibility must be checked; do not assume customer qualification):\n${JSON.stringify(activeProduct.eligibleOffers,null,2)}\n\n` : '';
      const crossSellTargets = activeProduct.crossSellTargets?.length ? `Configured cross-sell targets:\n${JSON.stringify(activeProduct.crossSellTargets,null,2)}\n\n` : '';
      const brand = `Brand identity: ${activeProduct.brandName || activeProduct.displayName}; URL: ${activeProduct.brandUrl || 'not configured'}; tone: ${activeProduct.brandIdentity?.tone || 'not configured'}\n\n`;
      setApprovedFacts(`${brand}${description}${benefits}${plans}${specialPlans}${offers}${crossSellTargets}${cohorts}${ctx}`);
      if (!audience || audience === 'All eligible audiences') setAudience(activeProduct.customerCohorts?.[0] || 'All eligible audiences');
    }
  }, [activeProduct, kbFiles, audience]);

  // Render branded PNG card on canvas whenever selectedAsset or activeProduct changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !selectedAsset) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prod = getProductByName(selectedAsset.product) || activeProduct;
    const primary = prod?.brandIdentity?.primaryColor || '#0F766E';
    const accent = prod?.brandIdentity?.accentColor || '#F59E0B';
    const copy = selectedAsset.copy_json;

    const w = 1080;
    const h = 1080;
    canvas.width = w;
    canvas.height = h;

    const target = copy.crossSellProduct ? getProductByName(copy.crossSellProduct) : undefined;
    const secondary = target?.brandIdentity?.primaryColor || primary;
    const brand = prod?.displayName || selectedAsset.product;
    const ink = '#172334';
    const font = (weight:number,size:number)=>`${weight} ${size}px system-ui, -apple-system, sans-serif`;
    const lines = (text:string,width:number) => {
      const result:string[]=[]; let line='';
      for(const word of text.trim().split(/\s+/)){
        if(line && ctx.measureText(line+' '+word).width>width){result.push(line);line='';}
        if(ctx.measureText(word).width>width){
          if(line){result.push(line);line='';}
          for(const char of Array.from(word)){if(line && ctx.measureText(line+char).width>width){result.push(line);line='';}line+=char;}
        }else line=line?line+' '+word:word;
      }
      if(line)result.push(line);return result;
    };
    const paint = (text:string,x:number,y:number,width:number,size:number,weight:number,color:string)=>{
      ctx.font=font(weight,size);ctx.fillStyle=color;
      const ls=lines(text,width);for(const line of ls){ctx.fillText(line,x,y);y+=size*1.3;}return y;
    };
    const isCross=!!copy.crossSellName;
    const blocks=copy.bulletPoints.map(text=>({text,color:isCross&&text.toLowerCase().includes(copy.crossSellName!.toLowerCase())?secondary:primary}));
    const headerColor=copy.generationContext?.primaryColor||primary;
    const accentColor=copy.generationContext?.accentColor||accent;
    const layout = (scale:number,draw:boolean)=>{
      let y=0;
      if(draw){ctx.fillStyle='#FFFFFF';ctx.fillRect(0,0,w,h);ctx.fillStyle=headerColor;ctx.fillRect(0,0,w,16);if(isCross){ctx.fillStyle=secondary;ctx.fillRect(w/2,0,w/2,16);}}
      const block=(text:string,x:number,width:number,size:number,weight:number,color:string)=>{
        ctx.font=font(weight,size*scale); const count=lines(text,width).length; if(draw)paint(text,x,y,width,size*scale,weight,color);y+=count*size*scale*1.3;};
      y=85;block(isCross?brand+'  ×  '+copy.crossSellName:brand,64,952,30,700,headerColor);
      y+=32;block(copy.headline,64,952,64,800,ink);
      y+=18;block(copy.subheadline,64,952,34,500,'#475569');
      y+=26;
      for(const item of blocks){
        if(draw){ctx.fillStyle=item.color;ctx.fillRect(64,y-22*scale,7,34*scale);}
        block(item.text,90,926,32,600,ink);y+=16;
      }
      return y;
    };
    let scale=1;while(layout(scale,false)>850&&scale>0.55)scale-=0.05;
    layout(scale,true);
    const ctaColor=isCross?secondary:headerColor;
    ctx.font=font(700,30);const ctaWidth=Math.min(952,Math.max(320,ctx.measureText(copy.ctaText).width+64));
    ctx.fillStyle=ctaColor;ctx.beginPath();ctx.roundRect(64,900,ctaWidth,74,14);ctx.fill();
    ctx.font=font(700,Math.min(30,30*(ctaWidth-48)/Math.max(1,ctx.measureText(copy.ctaText).width)));ctx.fillStyle='#FFFFFF';ctx.fillText(copy.ctaText,88,947);
    ctx.font=font(400,20);ctx.fillStyle='#475569';
    const destination=copy.destinationUrl ?? prod?.brandUrl ?? '';
    if(destination){let label=destination;try{label=new URL(destination).hostname}catch{label=destination;}ctx.fillText(label,64,1024);}
    ctx.fillStyle=accentColor;ctx.fillRect(64,1060,952,4);

  }, [selectedAsset, activeProduct, getProductByName]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProduct) return;
    setIsGenerating(true);
    try {
      const res = await fetch('/api/creative-studio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product: activeProduct.name,
          brandName: activeProduct.brandName || activeProduct.displayName,
          brandUrl: activeProduct.brandUrl || '',
          primaryColor: activeProduct.brandIdentity?.primaryColor || '#0F766E',
          accentColor: activeProduct.brandIdentity?.accentColor || '#F59E0B',
          crossSellColor: targetProduct?.brandIdentity?.primaryColor || '#0F766E',
          tone: activeProduct.brandIdentity?.tone || 'Clear, trustworthy, helpful',
          templateType,
          channel,
          goal,
          purpose, funnelStage, audience, campaignName, brief, platform,
          conversation, language, approvedUrl, leadId:leadId||undefined,
          approvedFacts,
          crossSellProduct: targetProduct?.name,
          crossSellFacts: targetFacts,
          crossSellBenefits: (targetProduct?.approvedBenefits||[]).filter(b=>b.trim()&&b.length<=200).slice(0,30),
          primaryBenefits: (activeProduct.approvedBenefits||[]).filter(b=>b.trim()&&b.length<=200).slice(0,30),
          crossSellName: targetProduct?.displayName,
          crossSellUrl: targetProduct?.brandUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Generation failed');
      setSelectedAsset(data.asset);
      setAssets((prev) => [data.asset, ...prev]);
      toast({ title: 'Creative Asset Generated', description: 'Review the copy, visual direction and channel checks before export.' });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Creative Generation Failed',
        description: err instanceof Error ? err.message : 'Unable to generate creative',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas || !selectedAsset) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedAsset.product}-${selectedAsset.template_type}.png`;
    a.click();
  };

  const handleDownloadHtml = () => {
    if (!selectedAsset?.html_content) return;
    const blob = new Blob([selectedAsset.html_content], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedAsset.product}-${selectedAsset.template_type}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadText = () => {
    if (!selectedAsset) return;
    const copy = selectedAsset.copy_json;
    const parts = [
      '# ' + selectedAsset.title,
      'Product: ' + selectedAsset.product,
      'Asset type: ' + selectedAsset.template_type,
      'Channel: ' + selectedAsset.channel,
      copy.subject ? 'Subject: ' + copy.subject : '',
      copy.preheader ? 'Preheader: ' + copy.preheader : '',
      copy.headline ? 'Headline: ' + copy.headline : '',
      copy.subheadline ? copy.subheadline : '',
      copy.primaryText ? '\\n## Primary text\\n' + copy.primaryText : '',
      copy.caption ? '\\n## Caption\\n' + copy.caption : '',
      copy.hashtags?.length ? 'Hashtags: ' + copy.hashtags.join(' ') : '',
      copy.emailBody ? '\\n## Main body\\n' + copy.emailBody : '',
      copy.longFormCopy ? '\\n## Long-form content\\n' + copy.longFormCopy : '',
      copy.sections?.length ? '\\n## Sections / cards\\n' + copy.sections.map(section=>'### '+section.heading+'\\n'+[section.assetType,section.channel,section.timing].filter(Boolean).join(' · ')+'\\n'+(section.subject?'Subject: '+section.subject+'\\n':'')+(section.preheader?'Preheader: '+section.preheader+'\\n':'')+section.body+(section.ctaText?'\\nCTA: '+section.ctaText:'')+(section.visualDirection?'\\nVisual: '+section.visualDirection:'')+(section.speakerNotes?'\\nSpeaker notes: '+section.speakerNotes:'')+(section.imagePrompt?'\\nImage prompt: '+section.imagePrompt:'')+(section.altText?'\\nAlt text: '+section.altText:'')).join('\\n\\n') : '',
      copy.script ? '\\n## Script\\n' + copy.script : '',
      copy.variants?.length ? '\\n## Variants\\n' + copy.variants.map(variant=>'### '+variant.label+'\\n'+variant.copy+(variant.rationale?'\\nRationale: '+variant.rationale:'')+(variant.audienceAngle?'\\nAudience: '+variant.audienceAngle:'')+(variant.imagePrompt?'\\nVisual prompt: '+variant.imagePrompt:'')).join('\\n\\n') : '',
      copy.imagePrompt ? '\\n## Visual-generation brief\\n' + copy.imagePrompt : '',
      copy.seoTitle ? 'SEO title: ' + copy.seoTitle : '',
      copy.metaDescription ? 'Meta description: ' + copy.metaDescription : '',
      copy.keywords?.length ? 'Keywords: ' + copy.keywords.join(', ') : '',
      copy.altText ? 'Alt text: ' + copy.altText : '',
      copy.missingFacts?.length ? '\\n## Missing facts / verification\\n' + copy.missingFacts.map(x=>'- '+x).join('\\n') : '',
      copy.productionNotes?.length ? '\\n## Production notes\\n' + copy.productionNotes.map(x=>'- '+x).join('\\n') : '',
    ].filter(Boolean).join('\\n\\n');
    const blob = new Blob([parts], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = selectedAsset.product + '-' + selectedAsset.template_type + '.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleApprove = async () => {
    if (!selectedAsset) return;
    const res = await fetch('/api/creative-studio', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: selectedAsset.id, status: 'approved' }),
    });
    if (res.ok) {
      const updated = { ...selectedAsset, status: 'approved' };
      setSelectedAsset(updated);
      setAssets((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      toast({ title: 'Asset Approved', description: 'Ready for authorized campaign handoff.' });
    } else { const body=await res.json().catch(()=>({}));toast({variant:'destructive',title:'Approval blocked',description:body.error||'Unable to approve asset'}); }
  };

  return (
    <div className="flex flex-col h-full">
      <PageHeader title="Full-Funnel Content & Creative Studio" />
      <main className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Palette className="h-6 w-6 text-primary" />
              Full-Funnel Content & Creative Studio
            </h1>
            <p className="text-sm text-muted-foreground">
              Active Brand: <strong>{activeProduct?.displayName}</strong>{' '}
              {activeProduct?.vertical ? `(${activeProduct.vertical})` : ''} — Generate WhatsApp cards, responsive email mailers, and cross-sell creatives.
            </p>
          </div>
          {activeProduct?.brandIdentity && (
            <div className="flex items-center gap-2 text-xs">
              <span
                className="inline-block h-4 w-4 rounded-full border"
                style={{ backgroundColor: activeProduct.brandIdentity.primaryColor }}
                title="Primary Brand Color"
              />
              <span
                className="inline-block h-4 w-4 rounded-full border"
                style={{ backgroundColor: activeProduct.brandIdentity.accentColor }}
                title="Accent Brand Color"
              />
              <Badge variant="outline">{activeProduct.brandIdentity.tone}</Badge>
            </div>
          )}
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Configure Branded Creative</CardTitle>
              <CardDescription>
                Grounded in {activeProduct?.displayName}&apos;s approved benefits and Knowledge Base.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleGenerate} className="space-y-4">
                <div className="rounded-lg border bg-muted/20 p-4 space-y-3">
                  <h3 className="font-semibold">Campaign, audience & context</h3>
                  <Label>CRM customer (optional personalisation)</Label>
                  <Select value={leadId||'none'} onValueChange={v=>{setLeadId(v==='none'?'':v);const lead=leads.find(l=>l.id===v);setConversation(lead?.notes||'');if(lead?.details){const profile=[lead.details.cohort,lead.details.customerType,lead.details.profession,lead.details.designation,lead.details.industry].filter(Boolean).join(' · ');if(profile)setAudience(profile);}}}>
                    <SelectTrigger><SelectValue placeholder="Select customer"/></SelectTrigger>
                    <SelectContent><SelectItem value="none">No individual customer · reusable asset</SelectItem>{leads.filter(l=>l.product===activeProduct?.name).map(l=><SelectItem key={l.id} value={l.id}>{l.name}{l.consent?'':' · consent not granted'}</SelectItem>)}</SelectContent>
                  </Select>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div><Label>Campaign objective</Label><Select value={purpose} onValueChange={v=>{setPurpose(v);const goals:Record<string,string>={awareness:'Build awareness and explain the selected product accurately',acquisition:'Attract qualified leads from the selected audience',consideration:'Help the audience understand and compare the product',conversion:'Help an interested audience take the next verified step',onboarding:'Help a new customer get started successfully',activation:'Help an eligible user reach the product’s first value moment',engagement:'Deliver useful ongoing product engagement',retention:'Reinforce ongoing value and reduce avoidable churn',renewal:'Explain verified renewal options clearly',cross_sell:'Introduce a relevant complementary product as an optional choice',win_back:'Re-engage an inactive audience without false urgency',referral:'Invite a satisfied customer to share a genuine recommendation',support:'Resolve a customer question with accurate guidance',education:'Teach the audience something useful and relevant',launch:'Introduce a new product or feature using verified launch details',announcement:'Communicate a verified update or announcement',thought_leadership:'Share a useful, evidence-led point of view',recap:'Summarize requested information and agreed next step',payment:'Help the customer understand a payment step',benefits:'Explain benefits relevant to the audience’s stated needs',callback:'Confirm a requested callback',comparison:'Clarify verified product or plan differences'};setGoal(goals[v]||goals.awareness);}}>
                      <SelectTrigger><SelectValue/></SelectTrigger><SelectContent>{OBJECTIVE_OPTIONS.map(([v,label])=><SelectItem key={v} value={v}>{label}</SelectItem>)}</SelectContent>
                    </Select></div>
                    <div><Label>Lifecycle / funnel stage</Label><Select value={funnelStage} onValueChange={setFunnelStage}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent>{FUNNEL_STAGES.map(([v,label])=><SelectItem key={v} value={v}>{label}</SelectItem>)}</SelectContent></Select></div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div><Label>Audience / cohort</Label><Input value={audience} onChange={e=>setAudience(e.target.value)} placeholder="Selected product’s customer segment"/></div>
                    <div><Label>Campaign / initiative name</Label><Input value={campaignName} onChange={e=>setCampaignName(e.target.value)} placeholder="Optional campaign name"/></div>
                  </div>
                  <Label>Creative brief / required outcome</Label>
                  <Textarea rows={4} maxLength={5000} value={brief} onChange={e=>setBrief(e.target.value)} placeholder="What should this asset achieve? Include the audience problem, key message, mandatory details and constraints."/>
                  <Label>Customer / source context (optional)</Label>
                  <Textarea rows={3} maxLength={12000} value={conversation} onChange={e=>setConversation(e.target.value)} placeholder="Use only when personalising from a call, support conversation, customer feedback or supplied source material. Remove unnecessary personal data."/>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div><Label>Language</Label><Select value={language} onValueChange={setLanguage}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent>{['English','Hindi','Hinglish'].map(l=><SelectItem key={l} value={l}>{l}</SelectItem>)}</SelectContent></Select></div>
                    <div><Label>Platform / placement (optional)</Label><Input value={platform} onChange={e=>setPlatform(e.target.value)} placeholder="e.g. Instagram Reels, Google Search"/></div>
                    <div><Label>Destination URL (optional)</Label><Input type="url" maxLength={2048} value={approvedUrl} onChange={e=>setApprovedUrl(e.target.value)} placeholder="Leave blank to use the product link when available"/><p className="text-xs text-muted-foreground">You can generate and review a draft without a link. Add a verified URL before publishing or sending.</p></div>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Asset / content type</Label>
                    <Select value={templateType} onValueChange={v=>{setTemplateType(v);setChannel(DEFAULT_CHANNEL_BY_ASSET[v]||'internal');}}>
                      <SelectTrigger><SelectValue/></SelectTrigger>
                      <SelectContent>{ASSET_TYPE_OPTIONS.map(([v,label])=><SelectItem key={v} value={v}>{label}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Channel / platform</Label>
                    <Select value={channel} onValueChange={setChannel}>
                      <SelectTrigger><SelectValue/></SelectTrigger>
                      <SelectContent>{CHANNEL_OPTIONS.map(([v,label])=><SelectItem key={v} value={v}>{label}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Cross-Sell Target Product (Optional)</Label>
                  <Select value={crossSellProduct} onValueChange={setCrossSellProduct}>
                    <SelectTrigger>
                      <SelectValue placeholder="None (single product)" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None (Single Product)</SelectItem>
                      {availableProducts
                        .filter((p) => p.name !== activeProduct?.name)
                        .map((p) => (
                          <SelectItem key={p.name} value={p.name}>
                            {p.displayName} {p.vertical ? `· ${p.vertical}` : ''}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>

                {targetProduct && <div className="rounded-lg border bg-muted/20 p-3 space-y-2"><h3 className="font-semibold text-sm">Cross-sell context · {targetProduct.displayName}</h3><p className="text-xs text-muted-foreground">Separate product knowledge included in generation. No bundled price or eligibility is assumed.</p><Textarea readOnly rows={4} value={targetFacts || 'No target product knowledge available. Add verified facts before generating.'}/></div>}
                <div className="space-y-1.5">
                  <Label>Specific campaign / content goal</Label>
                  <Input
                    required
                    value={goal}
                    onChange={(e) => setGoal(e.target.value)}
                    placeholder="e.g., Recover payment dropoff with annual plan clarity"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Auto-loaded Product Knowledge & Approved Facts</Label>
                  <Textarea
                    rows={6}
                    value={approvedFacts}
                    onChange={(e) => setApprovedFacts(e.target.value)}
                    placeholder="Automatically populated from the selected product catalogue and Knowledge Base. Review and add approved campaign facts, pricing rules, offers and disclaimers..."
                  />
                </div>

                <Button type="submit" className="w-full" disabled={isGenerating || (!!targetProduct && !targetFacts.trim())}>
                  {isGenerating ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Generating Creative...
                    </>
                  ) : (
                    <>
                      <Sparkles className="mr-2 h-4 w-4" /> Generate Content & Assets
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Content, Copy & Asset Preview</CardTitle>
                  <CardDescription>Review structured copy, long-form content, scripts, visual briefs and exportable branded assets.</CardDescription>
                </div>
                {selectedAsset && (
                  <Badge variant={selectedAsset.status === 'approved' ? 'default' : 'secondary'}>
                    {selectedAsset.status}
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {selectedAsset ? (
                <>
                  <div className="overflow-hidden rounded-lg border bg-muted/20 flex justify-center p-2">
                    <canvas
                      ref={canvasRef}
                      className="max-w-full h-auto rounded shadow-sm"
                      style={{ maxHeight: '360px' }}
                    />
                  </div>

                  {selectedAsset.copy_json.missingFacts?.length > 0 && (
                    <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
                      <p className="font-semibold flex items-center gap-1.5">
                        <AlertTriangle className="h-4 w-4" /> Factual Verification Required
                      </p>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {selectedAsset.copy_json.missingFacts.map((m, i) => (
                          <li key={i}>{m}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {Boolean(selectedAsset.copy_json.channelReview?.warnings?.length) && (
                    <div className="rounded-md border border-sky-300 bg-sky-50 p-3 text-xs text-sky-900 space-y-1">
                      <p className="font-semibold">Channel-specific production checks</p>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {(selectedAsset.copy_json.channelReview?.warnings || []).map((warning: string, i: number) => (
                          <li key={i}>{warning}</li>
                        ))}
                      </ul>
                      <p className="text-[11px]">Internal asset approval does not replace messaging-provider template approval or sender-managed unsubscribe configuration.</p>
                    </div>
                  )}

                  <div className="rounded-lg border p-4 space-y-3"><h3 className="font-semibold">Primary copy · {selectedAsset.channel}</h3>{selectedAsset.copy_json.subject&&<p className="text-sm"><strong>Subject:</strong> {selectedAsset.copy_json.subject}</p>}{selectedAsset.copy_json.preheader&&selectedAsset.channel==='email'&&<p className="text-xs text-muted-foreground"><strong>Preheader:</strong> {selectedAsset.copy_json.preheader}</p>}<p className="whitespace-pre-wrap text-sm leading-relaxed">{selectedAsset.copy_json.primaryText || selectedAsset.copy_json.caption || selectedAsset.copy_json.emailBody}</p>{selectedAsset.copy_json.caption && <div><h4 className="text-sm font-medium">Caption</h4><p className="whitespace-pre-wrap text-sm">{selectedAsset.copy_json.caption}</p></div>}{selectedAsset.copy_json.hashtags?.length ? <p className="text-sm text-primary">{selectedAsset.copy_json.hashtags.map(tag=>tag.startsWith('#')?tag:'#'+tag).join(' ')}</p> : null}<Button type="button" variant="outline" size="sm" onClick={()=>void navigator.clipboard.writeText(selectedAsset.copy_json.primaryText || selectedAsset.copy_json.caption || selectedAsset.copy_json.emailBody).then(()=>toast({title:'Copy copied'})).catch(()=>toast({variant:'destructive',title:'Clipboard unavailable'}))}>Copy primary copy</Button></div>
                  {selectedAsset.copy_json.longFormCopy && <div className="rounded-lg border p-4 space-y-2"><h3 className="font-semibold">Long-form content</h3><p className="whitespace-pre-wrap text-sm leading-relaxed">{selectedAsset.copy_json.longFormCopy}</p><Button type="button" variant="outline" size="sm" onClick={()=>void navigator.clipboard.writeText(selectedAsset.copy_json.longFormCopy||'').then(()=>toast({title:'Article / content copied'}))}>Copy long-form content</Button></div>}
                  {selectedAsset.copy_json.sections?.length ? <div className="rounded-lg border p-4 space-y-3"><h3 className="font-semibold">Structured sections / carousel cards</h3>{selectedAsset.copy_json.sections.map((section,i)=><div key={i} className="border-b pb-2 last:border-0"><h4 className="font-medium">{section.heading}</h4>{(section.assetType||section.channel||section.timing)&&<p className="text-xs text-primary">{[section.assetType,section.channel,section.timing].filter(Boolean).join(' · ')}</p>}{section.subject&&<p className="text-sm"><strong>Subject:</strong> {section.subject}</p>}{section.preheader&&<p className="text-xs text-muted-foreground"><strong>Preheader:</strong> {section.preheader}</p>}<p className="whitespace-pre-wrap text-sm text-muted-foreground">{section.body}</p>{section.ctaText&&<p className="text-xs"><strong>CTA:</strong> {section.ctaText}</p>}{section.visualDirection&&<p className="text-xs"><strong>Visual:</strong> {section.visualDirection}</p>}{section.speakerNotes&&<p className="text-xs text-muted-foreground"><strong>Speaker notes:</strong> {section.speakerNotes}</p>}{section.imagePrompt&&<p className="text-xs whitespace-pre-wrap"><strong>Image prompt:</strong> {section.imagePrompt}</p>}{section.altText&&<p className="text-xs text-muted-foreground"><strong>Alt text:</strong> {section.altText}</p>}</div>)}</div> : null}
                  {selectedAsset.copy_json.script && <div className="rounded-lg border p-4 space-y-2"><h3 className="font-semibold">Production script</h3><p className="whitespace-pre-wrap text-sm leading-relaxed">{selectedAsset.copy_json.script}</p><Button type="button" variant="outline" size="sm" onClick={()=>void navigator.clipboard.writeText(selectedAsset.copy_json.script||'').then(()=>toast({title:'Script copied'}))}>Copy script</Button></div>}
                  {selectedAsset.copy_json.variants?.length ? <div className="rounded-lg border p-4 space-y-3"><h3 className="font-semibold">Creative / copy variants</h3>{selectedAsset.copy_json.variants.map((variant,i)=><div key={i} className="border-b pb-2 last:border-0"><h4 className="font-medium">{variant.label}</h4><p className="whitespace-pre-wrap text-sm">{variant.copy}</p>{variant.rationale&&<p className="text-xs text-muted-foreground">{variant.rationale}</p>}{variant.audienceAngle&&<p className="text-xs">Audience: {variant.audienceAngle}</p>}{variant.imagePrompt&&<p className="text-xs whitespace-pre-wrap">Visual: {variant.imagePrompt}</p>}</div>)}</div> : null}
                  {selectedAsset.copy_json.imagePrompt && <div className="rounded-lg border p-4 space-y-2"><h3 className="font-semibold">Visual-generation brief</h3><p className="whitespace-pre-wrap text-sm">{selectedAsset.copy_json.imagePrompt}</p><p className="text-xs text-muted-foreground">This is a visual prompt for image generation. The PNG export above is a branded, text-led layout; it is not represented as an AI-generated photograph or illustration.</p><Button type="button" variant="outline" size="sm" onClick={()=>void navigator.clipboard.writeText(selectedAsset.copy_json.imagePrompt||'').then(()=>toast({title:'Visual prompt copied'}))}>Copy visual prompt</Button></div>}
                  {selectedAsset.copy_json.altText&&<p className="text-xs text-muted-foreground"><strong>Image alt text:</strong> {selectedAsset.copy_json.altText}</p>}
                  {(selectedAsset.copy_json.seoTitle || selectedAsset.copy_json.metaDescription || selectedAsset.copy_json.keywords?.length) ? <div className="rounded-lg border p-4 space-y-2"><h3 className="font-semibold">SEO metadata</h3>{selectedAsset.copy_json.seoTitle&&<p className="text-sm"><strong>Title:</strong> {selectedAsset.copy_json.seoTitle}</p>}{selectedAsset.copy_json.metaDescription&&<p className="text-sm"><strong>Description:</strong> {selectedAsset.copy_json.metaDescription}</p>}{selectedAsset.copy_json.keywords?.length&&<p className="text-sm"><strong>Keywords:</strong> {selectedAsset.copy_json.keywords.join(', ')}</p>}</div> : null}
                  {selectedAsset.copy_json.productionNotes?.length ? <div className="rounded-lg border p-4 space-y-2"><h3 className="font-semibold">Production notes</h3><ul className="list-disc pl-5 text-sm">{selectedAsset.copy_json.productionNotes.map((note,i)=><li key={i}>{note}</li>)}</ul></div> : null}
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={handleDownloadPng}>
                      <Download className="mr-1.5 h-4 w-4" /> Export PNG
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={handleDownloadText}>
                      <Download className="mr-1.5 h-4 w-4" /> Export Copy / Content
                    </Button>
                    {selectedAsset.html_content && <Button type="button" variant="outline" size="sm" onClick={handleDownloadHtml}>
                      <Code className="mr-1.5 h-4 w-4" /> Export HTML
                    </Button>}
                    <Button
                      type="button"
                      size="sm"
                      disabled={selectedAsset.status === 'approved' || !!selectedAsset.copy_json.missingFacts?.length}
                      onClick={() => void handleApprove()}
                    >
                      <CheckCircle className="mr-1.5 h-4 w-4" /> Approve Asset
                    </Button>
                  </div>
                </>
              ) : (
                <p className="text-sm text-muted-foreground py-12 text-center">
                  Generate a branded asset or select a saved asset below to preview and export.
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Saved Creative Library ({assets.filter(a=>a.product===activeProduct?.name).length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {!assets.some(a=>a.product===activeProduct?.name) ? (
              <p className="text-sm text-muted-foreground">No saved creatives yet.</p>
            ) : (
              assets.filter(a=>a.product===activeProduct?.name).map((a) => (
                <button
                  key={a.id}
                  onClick={() => setSelectedAsset(a)}
                  className="w-full flex items-center justify-between rounded-md border p-3 text-left hover:bg-muted/40 transition-colors"
                >
                  <div>
                    <p className="font-medium text-sm">{a.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {a.product} · {a.template_type} · {a.channel}
                      {a.copy_json.generationContext?.campaignName ? ' · ' + a.copy_json.generationContext.campaignName : ''}
                      {a.copy_json.generationContext?.funnelStage ? ' · ' + a.copy_json.generationContext.funnelStage : ''}
                    </p>
                    {a.copy_json.generationContext?.audience && <p className="text-xs text-muted-foreground">Audience: {a.copy_json.generationContext.audience}</p>}
                  </div>
                  <Badge variant={a.status === 'approved' ? 'default' : 'outline'}>{a.status}</Badge>
                </button>
              ))
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
