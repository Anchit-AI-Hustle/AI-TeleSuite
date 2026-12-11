"use client";

import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { CallScoringResultsCard } from '@/components/features/call-scoring/call-scoring-results-card';
import { exportPlainTextFile, downloadDataUriFile } from '@/lib/export';
import { TranscriptViewer } from '@/components/transcript/TranscriptViewer';
import { normalizeTranscript } from '@/lib/transcript/normalize';

import {
    Product,
    ScoreCallOutput,
} from '@/types';

import { Loader2, FileAudio, Download, Info, AlertTriangle } from 'lucide-react';

function getAudioExtension(dataUri?: string): string {
    if (!dataUri) return 'webm';
    if (dataUri.startsWith('data:audio/wav')) return 'wav';
    if (dataUri.startsWith('data:audio/mpeg') || dataUri.startsWith('data:audio/mp3')) return 'mp3';
    if (dataUri.startsWith('data:video/mp4') || dataUri.startsWith('data:audio/mp4')) return 'mp4';
    return 'webm';
}

export interface PostCallArtifacts {
    transcript: string;
    transcriptAccuracy?: string;
    audioUri?: string;
    recordingScope?: 'full' | 'customer_mic_only';
    score?: ScoreCallOutput;
    scoringStatus?: 'pending' | 'complete' | 'incomplete' | 'error';
    scoringMessage?: string;
}

export interface PostCallReviewProps {
    artifacts: PostCallArtifacts;
    agentName: string;
    userName: string;
    product: Product;
}

export function PostCallReview({ artifacts, agentName, userName, product }: PostCallReviewProps) {
    const isScoring = artifacts.scoringStatus === 'pending' || (!artifacts.score && !artifacts.scoringStatus);
    const isPartialRecording = artifacts.recordingScope === 'customer_mic_only';

    // Normalize transcript to canonical format
    const transcriptDoc = React.useMemo(() => {
        return normalizeTranscript(artifacts.transcript, {
            source: 'voice-sales-agent',
            defaultAgentName: agentName,
            defaultUserName: userName,
            mergeConsecutiveTurns: true,
        });
    }, [artifacts.transcript, agentName, userName]);

    return (
        <Card className="w-full max-w-4xl mx-auto mt-4">
            <CardHeader>
                <CardTitle>Call Review &amp; Scoring</CardTitle>
                <CardDescription>Review the completed call transcript, audio recording, and quality scoring status.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                {artifacts.audioUri && (
                     <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <Label htmlFor="final-audio">
                                {isPartialRecording ? 'Partial Call Recording (Customer Mic Only)' : 'Full Call Recording'}
                            </Label>
                            {isPartialRecording && (
                                <Badge variant="secondary" className="text-xs bg-amber-100 text-amber-900">
                                    Device speech not in audio track
                                </Badge>
                            )}
                        </div>
                        <audio id="final-audio" controls src={artifacts.audioUri} className="w-full mt-1 h-10">Your browser does not support the audio element.</audio>
                        {isPartialRecording && (
                            <p className="text-xs text-muted-foreground mt-1">
                                Browser device speech was used for the AI agent, so this recording contains customer microphone audio only. Both speakers are retained in the transcript below.
                            </p>
                        )}
                         <div className="mt-2 flex gap-2">
                             <Button variant="outline" size="xs" onClick={() => void downloadDataUriFile(artifacts.audioUri!, `CallRecording_${userName || 'User'}.${getAudioExtension(artifacts.audioUri)}`)}><FileAudio className="mr-1 h-3"/>Download Recording</Button>
                         </div>
                    </div>
                )}
                <div>
                    <Label htmlFor="final-transcript">Full Transcript</Label>
                    <ScrollArea className="h-40 mt-1 border rounded-md p-3">
                       <TranscriptViewer transcript={transcriptDoc} showTimestamps={true} agentPosition="left" />
                    </ScrollArea>
                    {artifacts.transcriptAccuracy && (
                      <p className="text-xs text-muted-foreground mt-2">Transcript accuracy estimate: {artifacts.transcriptAccuracy}</p>
                    )}
                     <div className="mt-2 flex gap-2">
                         <Button variant="outline" size="xs" onClick={() => exportPlainTextFile(`SalesCall_${userName || 'User'}_transcript.txt`, artifacts.transcript)}><Download className="mr-1 h-3"/>Download .txt</Button>
                     </div>
                </div>
                <Separator/>
                {isScoring && !artifacts.score && (
                     <div className="flex items-center gap-2 text-muted-foreground">
                        <Loader2 className="mr-2 h-4 w-4 animate-spin"/> Scoring in progress...
                     </div>
                )}
                {!artifacts.score && artifacts.scoringStatus === 'incomplete' && (
                    <Alert>
                        <Info className="h-4 w-4" />
                        <AlertTitle>Interaction Incomplete — Scoring Skipped</AlertTitle>
                        <AlertDescription>
                            {artifacts.scoringMessage || 'A conversation with both the agent and customer is required for quality scoring. Your transcript has been retained.'}
                        </AlertDescription>
                    </Alert>
                )}
                {!artifacts.score && artifacts.scoringStatus === 'error' && (
                    <Alert variant="destructive">
                        <AlertTriangle className="h-4 w-4" />
                        <AlertTitle>Call Scoring Failed</AlertTitle>
                        <AlertDescription>
                            {artifacts.scoringMessage || 'Unable to score this call.'}
                        </AlertDescription>
                    </Alert>
                )}
                {artifacts.score && (
                    <div className="space-y-2">
                        <h4 className="text-md font-semibold">Call Scoring Report</h4>
                        <CallScoringResultsCard results={artifacts.score} fileName={`Simulated Call - ${userName}`} agentName={agentName} product={product} isHistoricalView={true}/>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
