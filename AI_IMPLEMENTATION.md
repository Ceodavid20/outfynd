# AI implementation checklist

- [x] Install and run pinned local OWL-ViT garment detection and CLIP image/text embeddings.
- [x] Download public model weights explicitly; keep inference offline and private.
- [x] Persist authorised photo-analysis jobs and cache inventory image embeddings.
- [x] Show reviewable garment regions, colour suggestions and actual inventory matches.
- [x] Preserve size confirmation, approved-vendor rules, stock and exact/similar distinctions.
- [x] Connect reviewed visual results to private requests without trusting client rankings.
- [x] Exercise real model inference plus domain, API and browser failures/permissions.
- [x] Document model provenance, startup, limitations and remaining AI modules.

Scope: local photo understanding and image-similarity search. No external inference, paid API, invented confidence, automatic size inference, autonomous purchases, live identity checks or unrestricted sales chat. Existing bounded commercial policies remain authoritative.

## Photo-to-shopping improvements

- [x] Index detected garment crops from published catalogue references and measure actual retrieval.
- [x] Re-search user-reviewed crops and categories using real image embeddings.
- [x] Make each AI result shoppable with size, stock, price and city checks.
- [x] Show the source photo and detected pieces together; preserve analysis on refresh.
- [x] Bring photo search into shopper navigation and verify the full photo-to-bag path.

## Complete photo outfit prototype

- [x] Keep explicitly chosen listings and sizes for several detected pieces.
- [x] Restore the chosen fit after refresh and show its combined merchandise price.
- [x] Recheck stock and confirmed prices before adding the fit atomically.
- [x] Exercise one photo → four confirmed pieces → bag and delivery review.
