# Local photo AI

The first AI module understands private inspiration photos and ranks similar inventory. It uses pretrained models; no model has been trained specifically for outfynd. Payments, vendor verification and negotiation continue to follow the existing bounded domain rules.

## Setup and use

Run `npm ci`, then `npm run ai:setup` once, then `npm run dev`. Setup downloads approximately 299 MiB of public model files into `.data/ai-models`. The downloader pins revisions and expected file sizes, resumes by skipping complete files, and writes partial downloads separately. Do not serve `.data` publicly. `OUTFYND_MODEL_DIR` can point to another absolute local directory.

Sign in and open the Fynd tab. Upload a private photograph to start local analysis automatically. Tap an outlined garment or its piece selector to inspect similar stock. Filter size, maximum item price, actual listing colour and city. Select a listing, inspect its image and size chart, then explicitly choose a variant before adding it to the bag. The buyer’s reference photo is not attached to that bag item or shared with the seller. Analysis IDs are retained in the account-specific draft, so refreshing resumes the job or restores its results without starting another model run.

For edited crops, use the suggested pieces in the manual editor, adjust geometry/category and choose Search these crops with AI. The worker embeds the actual reviewed pixels again and preserves reviewed piece IDs. Explicitly entered sizes survive applying a new result for the same piece/category. New detections and new manual pieces always start with blank sizes. The private-request form remains available for pieces that need seller offers or a complete basket. Manual crop/tag entry remains available when models are missing, busy, or fail.

## Build a photo outfit

Each detected piece can be shopped individually or added to Your photo fit. Choose a real listing, explicitly select its size and press Use in my fit. The next unchosen piece becomes active. The review shows chosen listings, confirmed sizes, colours and their combined merchandise subtotal. Change or remove a piece, or add only the pieces chosen so far. Delivery is quoted in the bag.

The fit draft is stored in session storage under the signed-in owner and analysis ID. Refresh restores choices for that analysis. Starting a new analysis has a separate selection; adding the fit to the bag clears the draft. Drafts contain public listing/variant IDs and the price the buyer reviewed, not an inferred size or an automatic purchase decision.

Adding a fit sends one command for all chosen variants. Repeated variants are combined, and the current bag quantity is retained. The server rechecks approved inventory, available stock and each confirmed unit price in a transaction. A late failure rolls back the entire addition. A changed price requires another review rather than silently accepting the new value. Existing checkout approval and stock-reservation rules still apply.

## Models and provenance

| Purpose            | Local model                                  | Pinned revision                          | Provenance                                                                                                                                                                              |
| ------------------ | -------------------------------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Garment boxes      | Xenova/owlvit-base-patch32, quantized ONNX   | b75f4e52949639c3bb0b96546ea4149482f6e7ef | [Transformers.js conversion](https://huggingface.co/Xenova/owlvit-base-patch32) of [Google OWL-ViT](https://huggingface.co/google/owlvit-base-patch32); the base card lists Apache-2.0. |
| Image/text vectors | Xenova/clip-vit-base-patch32, quantized ONNX | 6b7c523703ae26e39be4b03774966f8571c7f523 | [CLIP ONNX model card](https://huggingface.co/Xenova/clip-vit-base-patch32), which lists MIT.                                                                                           |

`packages/ai/models.json` lists every downloaded file. Transformers.js 3.8.1 executes ONNX on the CPU. Inference explicitly disables remote model loading. The setup command contacts Hugging Face only to obtain public weights; request photos are not sent there. Model files are excluded from source control.

## Data and ranking

An authenticated same-origin request queues a private analysis for its owner. Only a buyer or creator can enqueue or read it. SQLite stores queued/running/completed/failed status, the source, model versions and results. One child worker runs at a time. Limits allow two pending jobs per owner and eight globally; repeated pending requests for the same source reuse their job. A worker is killed after 210 seconds, and abandoned running jobs expire after four minutes. Failures show a manual-entry fallback.

OWL-ViT proposes up to eight supported garment regions. Duplicate boxes are suppressed and nearby shoes can be grouped. When a top or shoes are missing from the whole-photo pass, a focused upper-body or footwear pass searches that region. CLIP text and strong local catalogue image comparisons refine jeans versus trousers, and colour text prompts suggest colours. Ambiguous colours remain blank for review. Sizes are never inferred.

CLIP embeds actual catalogue images plus detected garment crops from published tagged looks. The selected reference region follows the product category and tag location; an approximate tag crop remains a fallback when detection is unavailable. Public reference detections are cached in migration 006’s table by detector version, prompt/processing version and file metadata. Only local image files are accepted; user-supplied remote URLs are not fetched. Reference embeddings are cached by model revision, image metadata and crop. Catalogue comparisons use image-vector similarity with a smaller colour-text component. Scores are internal ordering values, not probabilities or identity evidence, and are excluded from the owner API response. The browser displays only Similar and product details. Results are filtered again against current approved inventory and stock; no internal vector or numeric similarity is returned. Stock and price rules remain authoritative when adding a variant or checking out.

A submitted request may reference only its owner's completed analysis of the same source. Rankings are read from the database, never supplied by the client. Visual ordering applies only to the category and geometry that were actually embedded. Editing a crop invalidates the old visual ordering; a new reviewed-crop search creates a new owned analysis with current rankings. Until then, manual tags remain the fallback. Confirmed colour, size, quantity, stock, approved vendors, budget and deadline remain constraints. Closest visual match orders eligible basket candidates using the reviewed visual results; cost and delivery options remain visible. No paid placement affects this ordering. Catalogue fixture identity is separately labelled and never inferred from a similar-looking image.

Private analysis and source photographs are owner-only. Private inspiration still needs the existing human privacy review before only the necessary garment crops reach eligible vendors. AI does not replace moderation. The local database retains analyses with the other demo data; production deletion and retention operations remain unfinished.

## Checks and limitations

`npm test` covers authorisation, input/crop validation, queue limits, result sanitisation, source binding, explicit sizes, stock/vendor filtering, geometry changes and visual basket policy. It also covers combined outfit quantities, stale confirmed prices and atomic rollback. It uses labelled test results and requires no model files. `npm run ai:smoke -- look-1` and `-- look-2` run actual models. Private diagnostic JSON is saved under `.data/ai-checks`.

`npm run test:e2e` includes an actual private upload → local model → refresh/resume → price/size filters → explicit variant selection → bag → edited-crop re-search → private request journey when model files are installed. A second real-model journey chooses four pieces from one photo, restores them after refresh, removes/re-adds a piece, adds the whole fit and checks the delivery review. Model journeys explicitly skip when the models are absent. It checks cross-account permissions and mobile/desktop overflow, and saves `docs/screenshots/ai-photo-*.png`.

`npm run ai:index` warms the approved local catalogue cache without uploading a private user image. `npm run ai:evaluate` executes the models on all six supplied public reference photos and a reviewed-crop search, writing `.data/ai-checks/evaluation.json`. The latest run found all 24 expected garment categories and ranked each indexed reference first; it also proposed two extra garment regions. This is a closed-catalogue regression check: the query photographs are themselves indexed references. It does not establish accuracy on unseen photographs, verified identity or calibrated confidence.

The evaluation observed roughly 6–10 seconds for subsequent photo searches after warming the references and about 32 seconds for its first cold search. Concurrent development/browser activity made some runs slower; one catalogue-warming run took about 78 seconds. Timing depends on CPU load, cache and catalogue size. A larger production catalogue needs a dedicated indexing and serving system.

Lighting, background context, layers, small accessories and similar garments can confuse both models; colours and nearest products can be wrong. Users can untick extra regions or add missing pieces and re-search corrected crops. There is no calibrated confidence, verified product identity, authenticity assessment, body measurement, fit prediction or automatic purchase. Dresses and unsupported garment types need broader category/model work. Fashion-specific evaluation on new consented photos, OCR/QR detection, wardrobe/styling modules and production worker operations remain future work.
