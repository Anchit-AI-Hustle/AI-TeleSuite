"use client";

import { useEffect, useMemo, useState } from "react";
import type { ScoreCallOutput } from "@/types";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TranscriptViewer } from "@/components/transcript/TranscriptViewer";
import { normalizeTranscript } from "@/lib/transcript/normalize";
import { useToast } from "@/hooks/use-toast";
import { downloadDataUriFile, exportPlainTextFile } from "@/lib/export";
import { audioExtensionFromDataUri } from '@/lib/audio-file';
import { generateCallScoreReportPdfBlob } from "@/lib/pdf-utils";
import type { HistoricalScoreItem } from '@/types';
import { Product } from "@/types";
import {
  metricCategoryDefinitions,
  UNCATEGORIZED_CATEGORY_KEY,
  groupMetricScoresByCategory,
  computeMetricCategoryAverages,
  formatCategoryAverage,
} from '@/lib/call-scoring-categories';
import {
  ThumbsUp, ThumbsDown, Star, AlertCircle, PlayCircle, Download, FileText,
  ChevronDown, TrendingUp, ShieldAlert, CheckSquare, MessageSquare, Goal,
  Voicemail, UserCheck, Languages, Radio, Gauge, Clock,
  Users, Handshake, Target, Check, Trophy, MessageCircleQuestion, Bot, GitCompareArrows, MessageCircle as MessageCircleIcon
} from "lucide-react";

const getCategoryFromScore = (score: number): string => {
  if (score >= 4.5) return "Excellent";
  if (score >= 3.5) return "Good";
  if (score >= 2.5) return "Average";
  if (score >= 1.5) return "Needs Improvement";
  return "Unsatisfactory";
};

const getCategoryBadgeVariant = (category?: string): "default" | "secondary" | "destructive" | "outline" => {
    switch (category?.toLowerCase()) {
      case 'excellent': return 'default';
      case 'good': return 'secondary';
      case 'average': return 'outline';
      case 'needs improvement': return 'destructive';
      case 'unsatisfactory': return 'destructive';
      default: return 'secondary';
    }
};

const renderStars = (score: number) => {
  const stars = [];
  for (let i = 1; i <= 5; i++) {
    stars.push(<Star key={i} className={`h-4 w-4 ${score >= i ? "text-yellow-400 fill-yellow-400" : "text-muted-foreground/50"}`} />);
  }
  return <div className="flex items-center gap-0.5">{stars}</div>;
};

const formatReportForTextExport = (results: ScoreCallOutput, fileName?: string, agentName?: string, product?: string): string => {
  let output = `--- Call Scoring Report: ${fileName || 'N/A'} ---\n\n`;
  output += `Overall Score: ${results.overallScore?.toFixed(1) || 'N/A'}/5\n`;
  output += `Categorization: ${results.callCategorisation || 'N/A'}\n\n`;
  output += `Conversion Readiness: ${results.conversionReadiness || 'N/A'}\n`;
  output += `Suggested Disposition: ${results.suggestedDisposition || 'N/A'}\n\n`;
  
  output += `--- SUMMARY & FEEDBACK ---\n`;
  output += `Summary: ${results.summary}\n\n`;
  output += `Strengths:\n- ${results.strengths.join('\n- ')}\n\n`;
  output += `Areas for Improvement:\n- ${results.areasForImprovement.join('\n- ')}\n\n`;
  if (results.redFlags && results.redFlags.length > 0) {
     output += `RED FLAGS:\n- ${results.redFlags.join('\n- ')}\n\n`;
  }
  
  output += `--- DETAILED METRICS ---\n`;
  const grouped = groupMetricScoresByCategory(results.metricScores ?? []);
  const averages = computeMetricCategoryAverages(results.metricScores ?? []);
  const orderedCategories = [
    ...metricCategoryDefinitions.map((definition) => definition.key),
    ...(grouped.has(UNCATEGORIZED_CATEGORY_KEY) ? [UNCATEGORIZED_CATEGORY_KEY] : []),
  ];

  orderedCategories.forEach((category) => {
    const metrics = grouped.get(category);
    if (!metrics || metrics.length === 0) return;
    const avgLabel = formatCategoryAverage(averages.get(category));
    output += `Category: ${category} (Avg: ${avgLabel})\n`;
    metrics.forEach((metric) => {
      output += `  Metric: ${metric.metric}\n`;
      output += `    Score: ${metric.score}/5\n`;
      output += `    Category Avg: ${avgLabel}\n`;
      output += `    Feedback: ${metric.feedback}\n\n`;
    });
  });
  
  if (results.improvementSituations && results.improvementSituations.length > 0) {
    output += `--- SITUATIONS FOR IMPROVEMENT ---\n\n`;
    results.improvementSituations.forEach((sit, index) => {
        output += `SITUATION ${index + 1}:\n`;
        if (sit.timeInCall) output += `  Time in Call: ${sit.timeInCall}\n`;
        output += `  Context: ${sit.context}\n`;
        if (sit.userDialogue) output += `  User Said: "${sit.userDialogue}"\n`;
        output += `  Agent's Actual Response: "${sit.agentResponse}"\n`;
        output += `  Suggested Better Response: "${sit.suggestedResponse}"\n\n`;
    });
  }
  
  output += `--- FULL TRANSCRIPT ---\n\n`;
  output += results.transcript;
  
  return output;
};


interface CallScoringResultsCardProps {
  results: Partial<ScoreCallOutput>;
  fileName?: string;
  agentName?: string;
  product?: Product;
  audioDataUri?: string;
  recordingId?: string;
  activityId?: string;
  recordingScope?: 'full' | 'customer_mic_only';
  isHistoricalView?: boolean;
}

export function CallScoringResultsCard({ results, fileName, agentName, product, audioDataUri, recordingId, activityId, recordingScope, isHistoricalView = false }: CallScoringResultsCardProps) {
  const { toast } = useToast();
  const [resolvedAudioDataUri, setResolvedAudioDataUri] = useState<string | undefined>(audioDataUri);
  const [recordingLoading, setRecordingLoading] = useState(false);
  const [recordingError, setRecordingError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setResolvedAudioDataUri(audioDataUri);
    setRecordingError(null);
    if (audioDataUri || !recordingId || !activityId) {
      setRecordingLoading(false);
      return;
    }
    setRecordingLoading(true);
    void fetch('/api/voice-recordings?activityId=' + encodeURIComponent(activityId), { cache: 'no-store' })
      .then(async response => {
        const payload = await response.json().catch(() => ({})) as { audioDataUri?: string; error?: string };
        if (!response.ok || !payload.audioDataUri) throw new Error(payload.error || 'Saved recording is unavailable.');
        if (active) setResolvedAudioDataUri(payload.audioDataUri);
      })
      .catch(error => { if (active) setRecordingError(error instanceof Error ? error.message : 'Could not load recording.'); })
      .finally(() => { if (active) setRecordingLoading(false); });
    return () => { active = false; };
  }, [audioDataUri, recordingId, activityId]);
  
   const handleDownloadReport = async (format: 'pdf' | 'doc') => {
      if (!results.overallScore) {
        toast({variant: 'destructive', title: 'Cannot Download', description: 'Report data is incomplete due to a scoring error.'});
        return;
      }
      const itemForPdfExport: HistoricalScoreItem = {
          id: `export-${Date.now()}`,
          timestamp: new Date().toISOString(),
          module: "Call Scoring",
          details: {
            fileName: fileName || "Scored Call",
            agentNameFromForm: agentName,
            status: 'Complete',
            scoreOutput: results as ScoreCallOutput,
            audioDataUri: resolvedAudioDataUri,
          },
          product: product,
      };

      if (format === 'pdf') {
        try {
          const pdfBlob = await generateCallScoreReportPdfBlob(itemForPdfExport);
          const link = document.createElement('a');
          link.href = URL.createObjectURL(pdfBlob);
          link.download = `Call_Report_${(fileName || 'report').replace(/[^a-zA-Z0-9]/g, '_')}.pdf`;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          URL.revokeObjectURL(link.href);
          toast({ title: "Report Exported", description: `PDF report has been downloaded.` });
        } catch (e) {
          toast({variant: 'destructive', title: 'PDF Export Failed', description: (e as Error).message});
        }
      } else {
          const textContent = formatReportForTextExport(results as ScoreCallOutput, fileName, agentName, product);
          exportPlainTextFile(`Call_Report_${(fileName || 'report').replace(/[^a-zA-Z0-9]/g, '_')}.doc`, textContent);
          toast({ title: "Report Exported", description: `Text report for Word has been downloaded.` });
      }
  };
  
  type MetricScore = ScoreCallOutput["metricScores"][number];

  const renderMetric = (metricName: string, metric: MetricScore, categoryAverage?: number) => (
      <div key={metricName} className="py-2 px-3 border-b last:border-b-0">
          <div className="flex justify-between items-center">
              <h4 className="font-medium text-sm text-foreground">{metricName}</h4>
              <div className="flex items-center gap-2 text-xs sm:text-sm">
                  <span className="font-semibold text-sm">{metric.score?.toFixed(1) || 'N/A'}/5</span>
                  <span className="text-[11px] text-muted-foreground hidden sm:inline">
                    Cat. Avg: {formatCategoryAverage(categoryAverage)}
                  </span>
                  {renderStars(metric.score || 0)}
                  <Badge variant={getCategoryBadgeVariant(getCategoryFromScore(metric.score || 0))} className="text-xs w-28 text-center justify-center">
                      {getCategoryFromScore(metric.score || 0)}
                  </Badge>
              </div>
          </div>
          <div className="text-[11px] text-muted-foreground mt-1 sm:hidden">
            Category Avg: {formatCategoryAverage(categoryAverage)}
          </div>
          <p className="text-xs text-muted-foreground mt-1.5 pl-1">{metric.feedback}</p>
      </div>
  );

  const categoryIconMap: Record<string, React.ElementType> = {
    'Introduction & Rapport Building': Voicemail,
    'Pitch & Product Communication': Handshake,
    'Customer Engagement & Control': GitCompareArrows,
    "Agent's Tonality & Soft Skills": Radio,
    'Needs Discovery & Qualification': MessageCircleQuestion,
    'Sales Process & Hygiene': CheckSquare,
    'Objection Handling & Closing': Goal,
    [UNCATEGORIZED_CATEGORY_KEY]: TrendingUp,
  };

  const metricScores = results.metricScores ?? [];

  const groupedMetrics = useMemo(
    () => groupMetricScoresByCategory(metricScores),
    [metricScores]
  );

  const categoryAverages = useMemo(
    () => computeMetricCategoryAverages(metricScores),
    [metricScores]
  );

  const unmatchedMetrics = groupedMetrics.get(UNCATEGORIZED_CATEGORY_KEY) ?? [];
  const accordionDefaultValues =
    metricScores.length > 0
      ? [
          ...metricCategoryDefinitions.map((definition) => definition.key),
          UNCATEGORIZED_CATEGORY_KEY,
        ]
      : metricCategoryDefinitions.map((definition) => definition.key);

  if (results.callCategorisation === "Error") {
      return (
          <Alert variant="destructive" className="w-full max-w-4xl">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Scoring Error for: {fileName}</AlertTitle>
              <Accordion type="single" collapsible className="w-full text-xs">
                  <AccordionItem value="item-1" className="border-b-0">
                      <AccordionTrigger className="p-0 hover:no-underline [&[data-state=open]&gt;svg]:text-destructive-foreground [&_svg]:ml-1">View error details</AccordionTrigger>
                      <AccordionContent className="pt-2">
                          <pre className="whitespace-pre-wrap break-all bg-destructive/10 p-2 rounded-md font-mono text-xs">{results.summary || "No specific error message available."}</pre>
                      </AccordionContent>
                  </AccordionItem>
              </Accordion>
          </Alert>
      );
  }

  return (
      <div className="w-full">
          <div className="flex justify-end mb-4">
               <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                      <Button variant="outline" size="sm"><Download className="mr-2 h-4 w-4" /> Download Full Report</Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                      <DropdownMenuItem onClick={() => handleDownloadReport('pdf')}>
                         <FileText className="mr-2 h-4 w-4"/> Download as PDF
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handleDownloadReport('doc')}>
                         <FileText className="mr-2 h-4 w-4"/> Download as Text for Word
                      </DropdownMenuItem>
                  </DropdownMenuContent>
              </DropdownMenu>
          </div>
           {(resolvedAudioDataUri || recordingLoading || recordingError) && (
              <div className="mb-4">
                  <h3 className="text-md font-semibold text-foreground mb-2 flex items-center"><PlayCircle className="mr-2 h-5 w-5 text-primary"/>{recordingScope === 'customer_mic_only' ? 'Customer Microphone Recording' : 'Call Audio Playback'}</h3>
                  {recordingLoading ? <p className="text-sm text-muted-foreground">Loading saved recording…</p> : resolvedAudioDataUri ? (
                    <div className="flex items-center gap-2">
                      <audio controls src={resolvedAudioDataUri} className="w-full h-10" preload="metadata">Your browser does not support the audio element.</audio>
                      <Button variant="outline" size="icon" title="Download audio file" onClick={() => downloadDataUriFile(resolvedAudioDataUri, (fileName || 'audio_file') + '.' + audioExtensionFromDataUri(resolvedAudioDataUri))}>
                        <Download className="h-4 w-4"/>
                      </Button>
                    </div>
                  ) : <p className="text-xs text-destructive">{recordingError || 'Audio recording is not available.'}</p>}
                  {recordingScope === 'customer_mic_only' && <p className="mt-1 text-xs text-muted-foreground">Only customer microphone audio was captured; agent device speech is preserved in the transcript.</p>}
              </div>
          )}
          
          <Tabs defaultValue="summary" className="w-full">
            <TabsList className="grid w-full grid-cols-2 md:grid-cols-4 h-auto">
                <TabsTrigger value="summary" className="text-xs md:text-sm">Summary & Coaching</TabsTrigger>
                <TabsTrigger value="metrics" className="text-xs md:text-sm">Detailed Metrics</TabsTrigger>
                <TabsTrigger value="situations" className="text-xs md:text-sm">Situations</TabsTrigger>
                <TabsTrigger value="transcript" className="text-xs md:text-sm">Full Transcript</TabsTrigger>
            </TabsList>

            <TabsContent value="summary" className="mt-4 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="p-4 border rounded-lg bg-card"><div className="text-xs text-muted-foreground">Overall Score</div><div className="text-2xl font-bold">{results.overallScore?.toFixed(1) || 'N/A'}/5</div></div>
                    <div className="p-4 border rounded-lg bg-card"><div className="text-xs text-muted-foreground">Conversion Readiness</div><div><Badge variant={results.conversionReadiness === 'High' ? 'default' : results.conversionReadiness === 'Medium' ? 'secondary' : 'destructive'} >{results.conversionReadiness}</Badge></div></div>
                    <div className="p-4 border rounded-lg bg-card"><div className="text-xs text-muted-foreground">Categorization</div><div><Badge variant={getCategoryBadgeVariant(results.callCategorisation)}>{results.callCategorisation}</Badge></div></div>
                    <div className="p-4 border rounded-lg bg-card"><div className="text-xs text-muted-foreground">Suggested Disposition</div><div className="font-semibold">{results.suggestedDisposition || 'N/A'}</div></div>
                </div>
                
                 {results.transcriptAccuracy && results.transcriptAccuracy !== 'Provided as Text' && (
                    <Alert><AlertDescription className="text-xs">Transcript Accuracy Assessment: {results.transcriptAccuracy}</AlertDescription></Alert>
                )}


                {results.redFlags && results.redFlags.length > 0 && (
                    <Card className="border-destructive bg-destructive/15">
                        <CardHeader className="pb-2">
                          <CardTitle className="text-md flex items-center gap-2 text-destructive">
                            <ShieldAlert />
                            Critical Red Flags
                          </CardTitle>
                        </CardHeader>
                        <CardContent>
                          <ul className="list-disc pl-5 space-y-1 text-sm text-destructive marker:text-destructive/90">
                            {results.redFlags.map((flag, i) => (
                              <li key={`flag-${i}`}>{flag}</li>
                            ))}
                          </ul>
                        </CardContent>
                    </Card>
                )}
                <Card>
                    <CardHeader className="pb-2"><CardTitle className="text-md flex items-center gap-2"><ThumbsUp className="text-green-500"/>Key Strengths</CardTitle></CardHeader>
                    <CardContent>
                      <ul className="list-disc pl-5 space-y-1 text-sm text-muted-foreground">
                        {results.strengths?.map((s, i) => <li key={`strength-${i}`}>{s}</li>)}
                      </ul>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-2"><CardTitle className="text-md flex items-center gap-2"><ThumbsDown className="text-amber-500"/>Areas for Improvement</CardTitle></CardHeader>
                    <CardContent>
                      <ul className="list-disc pl-5 space-y-1 text-sm text-muted-foreground">
                         {results.areasForImprovement?.map((g, i) => <li key={`gap-${i}`}>{g}</li>)}
                      </ul>
                    </CardContent>
                </Card>
            </TabsContent>

            <TabsContent value="metrics" className="mt-4">
                 <Accordion type="multiple" defaultValue={accordionDefaultValues} className="w-full space-y-2">
                    {metricCategoryDefinitions.map(({ key }) => {
                      const Icon = categoryIconMap[key] || Trophy;
                      const relevantMetrics = groupedMetrics.get(key) ?? [];
                      if (relevantMetrics.length === 0) return null;
                      const categoryAverage = categoryAverages.get(key);

                      return (
                        <AccordionItem value={key} key={key}>
                          <AccordionTrigger className="text-md font-semibold hover:no-underline bg-muted/30 px-4 py-3 rounded-md">
                            <div className="flex flex-wrap items-center gap-2 w-full">
                              <span className="flex items-center gap-2">
                                <Icon className="h-5 w-5"/>
                                {key}
                              </span>
                              <span className="ml-auto text-xs text-muted-foreground">
                                Avg: {formatCategoryAverage(categoryAverage)}
                              </span>
                            </div>
                          </AccordionTrigger>
                          <AccordionContent className="pt-3 px-1">
                            <Card><CardContent className="p-0 divide-y">
                              {relevantMetrics.map((metric) => renderMetric(metric.metric, metric, categoryAverage))}
                            </CardContent></Card>
                          </AccordionContent>
                        </AccordionItem>
                      );
                    })}
                    {unmatchedMetrics.length > 0 && (
                      <AccordionItem value={UNCATEGORIZED_CATEGORY_KEY} key={UNCATEGORIZED_CATEGORY_KEY}>
                        <AccordionTrigger className="text-md font-semibold hover:no-underline bg-muted/30 px-4 py-3 rounded-md">
                          <div className="flex flex-wrap items-center gap-2 w-full">
                            <span className="flex items-center gap-2">
                              <TrendingUp className="h-5 w-5"/>
                              {UNCATEGORIZED_CATEGORY_KEY}
                            </span>
                            <span className="ml-auto text-xs text-muted-foreground">
                              Avg: {formatCategoryAverage(categoryAverages.get(UNCATEGORIZED_CATEGORY_KEY))}
                            </span>
                          </div>
                        </AccordionTrigger>
                        <AccordionContent className="pt-3 px-1">
                          <Card><CardContent className="p-0 divide-y">
                            {unmatchedMetrics.map((metric) => renderMetric(metric.metric, metric, categoryAverages.get(UNCATEGORIZED_CATEGORY_KEY)))}
                          </CardContent></Card>
                        </AccordionContent>
                      </AccordionItem>
                    )}
                </Accordion>
            </TabsContent>
            
            <TabsContent value="situations" className="mt-4">
                {results.improvementSituations && results.improvementSituations.length > 0 ? (
                    <div className="space-y-3">
                        {results.improvementSituations.map((situation, index) => (
                           <Card key={index}>
                                <CardHeader className="pb-2 pt-3 px-4">
                                    <CardTitle className="text-sm font-semibold">Situation {index + 1}: {situation.context}</CardTitle>
                                    {situation.timeInCall && <CardDescription className="text-xs">Time in call: {situation.timeInCall}</CardDescription>}
                                </CardHeader>
                                <CardContent className="px-4 pb-3 space-y-2 text-xs">
                                   {situation.userDialogue && (
                                     <div>
                                         <h4 className="font-semibold text-green-700 flex items-center"><Users size={14} className="mr-1.5"/>User Said:</h4>
                                         <p className="italic text-muted-foreground ml-5">"{situation.userDialogue}"</p>
                                     </div>
                                   )}
                                   <div>
                                       <h4 className="font-semibold text-red-600 flex items-center"><Bot size={14} className="mr-1.5"/>Agent's Actual Response:</h4>
                                       <p className="italic text-muted-foreground ml-5">"{situation.agentResponse}"</p>
                                   </div>
                                    <div>
                                       <h4 className="font-semibold text-blue-600 flex items-center"><MessageCircleIcon size={14} className="mr-1.5"/>Suggested Better Response:</h4>
                                       <p className="italic text-muted-foreground ml-5">"{situation.suggestedResponse}"</p>
                                   </div>
                                </CardContent>
                           </Card>
                        ))}
                    </div>
                ) : (
                    <p className="text-center text-muted-foreground p-4">No specific improvement situations were highlighted by the AI for this call.</p>
                )}
            </TabsContent>

            <TabsContent value="transcript" className="mt-4">
                <Card><CardContent className="p-3">
                    <ScrollArea className="h-[400px] w-full">
                        <TranscriptViewer 
                          transcript={normalizeTranscript(
                            results.transcript || "", 
                            { source: 'call-scoring', mergeConsecutiveTurns: true }
                          )} 
                          showTimestamps={true}
                          agentPosition="left"
                        />
                    </ScrollArea>
                </CardContent></Card>
            </TabsContent>

          </Tabs>
      </div>
  );
}
