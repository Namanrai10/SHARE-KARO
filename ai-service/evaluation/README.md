# Viva evaluation

- **Image category accuracy:** collect around 30 permitted, labeled item photos in folders named with category slugs. Run `python evaluation/image_eval.py evaluation/images`. This reports exact-category accuracy; the model's top-1 ImageNet label can still map to `others` when a photo is ambiguous.
- **Search precision@5:** run `python evaluation/search_eval.py`. It scores 15 English/Hinglish queries against a small labeled catalog; replace or extend the catalog with your own sampled listings before presenting results.
- **Recommendation precision@5:** run `python evaluation/recommendation_eval.py`. It measures how many top-five suggestions match the known interest category in four small profiles.

These are lightweight classroom checks, not a claim of production accuracy. Report the sample size and the actual command output in a viva.
