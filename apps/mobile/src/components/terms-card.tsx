import { Card } from '@/components/card';
import { ThemedText } from '@/components/themed-text';
import type { ContentTerms } from '@/lib/types';

/** Plain-language content terms (PRD 5.7), exactly as stored for this version. */
export function TermsCard({ terms }: { terms: ContentTerms }) {
  return (
    <Card>
      <ThemedText type="smallBold">
        {terms.title} · v{terms.version}
      </ThemedText>
      {terms.is_draft ? (
        <ThemedText type="small" themeColor="textSecondary">
          Draft terms for testing. Not yet reviewed by a lawyer.
        </ThemedText>
      ) : null}
      <ThemedText type="small">{terms.body}</ThemedText>
      <ThemedText type="smallBold">
        {terms.creator_may_post
          ? 'The creator may also post the video on their own channels (with disclosure).'
          : 'The creator may not post the video on their own channels.'}
      </ThemedText>
    </Card>
  );
}
