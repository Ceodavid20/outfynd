# Local photo AI

The first AI module understands private inspiration photos and ranks similar inventory. It uses pretrained models; no model has been trained specifically for outfynd. Payments, vendor verification and negotiation continue to follow the existing bounded domain rules.

## Setup and use

Run `npm ci`, then `npm run ai:setup` once, then `npm run dev`. Setup downloads approximately 299 MiB of public model files into `.data/ai-models`. The downloader pins revisions and expected file sizes, resumes by skipping complete files, and writes partial downloads separately. Do not serve `.data` publicly. `OUTFYND_MODEL_DIR` can point to another absolute local directory.

Sign in and open Find my fit. Upload a private photograph, choose Analyse photo, select the pieces to use, then review the crops, categories and colours. Enter every size explicitly. Submit a private request to compare actual stock and baskets. Manual crop/tag entry remains available when models are missing, busy, or fail.

## Models and provenance

| Purpose            | Local model                                  | Pinned revision                          | Provenance                                                                                                                                                                              |
| ------------------ | -------------------------------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Garment boxes      | Xenova/owlvit-base-patch32, quantized ONNX   | b75f4e52949639c3bb0b96546ea4149482f6e7ef | [Transformers.js conversion](https://huggingface.co/Xenova/owlvit-base-patch32) of [Google OWL-ViT](https://huggingface.co/google/owlvit-base-patch32); the base card lists Apache-2.0. |
| Image/text vectors | Xenova/clip-vit-base-patch32, quantized ONNX | 6b7c523703ae26e39be4b03774966f8571c7f523 | [CLIP ONNX model card](https://huggingface.co/Xenova/clip-vit-base-patch32), which lists MIT.                                                                                           |

`packages/ai/models.json` lists every downloaded file. Transformers.js 3.8.1 executes ONNX on the CPU. Inference explicitly disables remote model loading. The setup command contacts Hugging Face only to obtain public weights; request photos are not sent there. Model files are excluded from source control.

## Data and ranking

An authenticated same-origin request queues a private analysis for its owner. Only a buyer or creator can enqueue or read it. SQLite stores queued/running/completed/failed status, the source, model versions and results. One child worker runs at a time. Limits allow two pending jobs per owner and eight globally; repeated pending requests for the same source reuse their job. A worker is killed after 210 seconds, and abandoned running jobs expire after four minutes. Failures show a manual-entry fallback.

OWL-ViT proposes up to eight supported garment regions. Duplicate boxes are suppressed and nearby shoes can be grouped. CLIP refines jeans versus trousers and compares colour text prompts. Ambiguous colours remain blank for review. Sizes are never inferred.

CLIP embeds actual catalogue images plus approximate crops around product tags in published looks. Only local image files are accepted; user-supplied remote URLs are not fetched. Reference embeddings are cached by model revision, image metadata and crop. Catalogue comparisons use image-vector similarity with a smaller colour-text component. Scores are internal ordering values, not probabilities or identity evidence, and are excluded from the owner API response. The browser displays only Similar and product details.

A submitted request may reference only its owner's completed analysis of the same source. Rankings are read from the database, never supplied by the client. Visual ordering applies only to unchanged garment category and geometry; edited crops fall back to reviewed tags. Confirmed colour, size, quantity, stock, approved vendors, budget and deadline remain constraints. Closest visual match orders eligible basket candidates using the reviewed visual results; cost and delivery options remain visible. No paid placement affects this ordering. Catalogue fixture identity is separately labelled and never inferred from a similar-looking image.

Private analysis and source photographs are owner-only. Private inspiration still needs the existing human privacy review before only the necessary garment crops reach eligible vendors. AI does not replace moderation. The local database retains analyses with the other demo data; production deletion and retention operations remain unfinished.

## Checks and limitations

`npm test` covers authorisation, input/crop validation, queue limits, result sanitisation, source binding, explicit sizes, stock/vendor filtering, geometry changes and visual basket policy. It uses labelled test results and requires no model files. `npm run ai:smoke -- look-1` and `-- look-2` run actual models. Private diagnostic JSON is saved under `.data/ai-checks`.

`npm run test:e2e` includes an actual private upload → local model → review → confirmed size → private request journey when model files are installed. That test explicitly skips when the models are absent. It checks cross-account permissions and mobile/desktop overflow, and saves `docs/screenshots/ai-photo-*.png`.

The observed local inference runs took approximately 6–14 seconds on this Mac; timing depends on cache, CPU and photo. These are smoke checks, not an accuracy benchmark. The first supplied photo produced jacket, top, jeans and shoe regions. Another supplied photo missed some visible pieces. Lighting, skin/background context, layers, small accessories and similar garments can confuse both models; colours and nearest products can be wrong. There is no calibrated confidence, verified product identity, authenticity assessment, body measurement, fit prediction or automatic purchase. Dresses and unsupported garment types require manual category handling or later model work. Fashion-specific evaluation, broader categories, OCR/QR detection, wardrobe/styling modules and production worker operations remain future work.
