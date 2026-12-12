import { Button } from '@/components/ui/button';
import { type VoiceCallReview, voiceCallReviewLabels } from '@/lib/transcript/voice-call-review';

export function VoiceCallFeedback({ review, score, onRetry }: {
  review: VoiceCallReview;
  score?: number;
  onRetry?: () => void;
}) {
  return (
    <section role="status" className="space-y-2 rounded-md border bg-muted/30 p-4">
      <h4 className="text-sm font-semibold">
        {voiceCallReviewLabels[review.status]}{score !== undefined ? ` · ${score.toFixed(1)}/5` : ''}
        {review.openingChecks && ` · ${review.openingChecks.filter(check => check.observed).length}/${review.openingChecks.length} opening checks`}
      </h4>
      <p className="text-sm text-muted-foreground">{review.feedback}</p>
      {review.openingChecks && (
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {review.openingChecks.map(check => <li key={check.label}>{check.label} — {check.observed ? 'Observed' : 'Not observed'}</li>)}
        </ul>
      )}
      {review.status === 'retry' && onRetry && <Button type="button" size="sm" variant="outline" onClick={onRetry}>Retry scoring</Button>}
    </section>
  );
}
