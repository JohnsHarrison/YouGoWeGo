-- Content terms version 2: adds the restaurant's Showcase (0025) and names social media
-- explicitly. New offers use the latest version; collabs already offered or accepted keep
-- the version they agreed to (collabs.terms_version).
--
-- Still marked as a draft (the app shows a banner) until a lawyer has reviewed it.

insert into public.content_terms (version, title, body, creator_may_post, is_draft) values (
  2,
  'Tier 1 content terms (draft)',
  $terms$1. What the restaurant can do with the video
In exchange for the food and drinks listed on this offer, the creator gives the restaurant a broad, perpetual, worldwide, royalty-free license to use, post, edit and share the delivered video on any of the restaurant's own channels, including its social media accounts and paid ads.

2. The restaurant's Showcase
This license includes the restaurant's Showcase on MeGoWeGo, a page where it features collab videos. The restaurant may add the video to its Showcase, remove it, and add it back at any time, without asking the creator again. While the video is in the Showcase, it may be shown alongside tags chosen by the restaurant, such as the menu items featured, and may be visible to anyone who views the restaurant on MeGoWeGo, including people who aren't signed in.

3. The creator's rights
The creator keeps ownership of the video and may also post it on their own channels. If they do, they must clearly disclose that the meal was gifted (for example #ad or "gifted"), as US advertising rules (FTC) require.

4. Respecting the creator
The restaurant will not alter the video, or tag it, in a way that misrepresents the creator.$terms$,
  true,
  true
);
