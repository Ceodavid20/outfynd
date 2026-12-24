import Link from "next/link";
import { ArrowRight, ArrowUpRight, Camera, Shirt } from "lucide-react";
import styles from "./not-found-page.module.css";

export default function NotFoundPage({ seller = false }: { seller?: boolean }) {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Link href="/" className={styles.brand} aria-label="outfynd home">
          <img
            src="/brand/wordmark.svg?v=2"
            alt="outfynd"
            width="150"
            height="41"
          />
          {seller && <span>sellers</span>}
        </Link>
        <Link className={styles.homeLink} href="/">
          {seller ? "Seller home" : "Back to home"}
          <ArrowUpRight size={17} aria-hidden="true" />
        </Link>
      </header>

      <main id="main-content" tabIndex={-1} className={styles.main}>
        <div className={styles.copy}>
          <p className={styles.eyebrow}>
            <span /> 404 · PAGE NOT FOUND
          </p>
          <h1>
            {seller ? (
              <>
                A little off
                <br />
                the rack.
              </>
            ) : (
              <>
                This look
                <br />
                got away.
              </>
            )}
          </h1>
          <p className={styles.description}>
            {seller
              ? "We couldn’t fynd this page. Let’s get you back to your business and keep those good finds moving."
              : "We couldn’t fynd this page. The link may have moved, but your next great find is still out there."}
          </p>
          <nav className={styles.actions} aria-label="Find your way back">
            <Link className={styles.primary} href={seller ? "/" : "/explore"}>
              {seller ? "Back to seller home" : "Explore looks"}
              <ArrowRight size={20} aria-hidden="true" />
            </Link>
            <Link
              className={styles.secondary}
              href={seller ? "/inventory" : "/find"}
            >
              {seller ? (
                <Shirt size={19} aria-hidden="true" />
              ) : (
                <Camera size={19} aria-hidden="true" />
              )}
              {seller ? "Your inventory" : "Fynd with a photo"}
            </Link>
          </nav>
        </div>

        <div className={styles.art} aria-hidden="true">
          <span className={styles.artLabel}>THE ONE THAT GOT AWAY</span>
          <div className={styles.numbers}>
            <span>4</span>
            <span className={styles.zero} />
            <span>4</span>
          </div>
          <div className={styles.ticket}>
            <span className={styles.ticketHole} />
            <span className={styles.ticketBrand}>outfynd</span>
            <div className={styles.scan}>
              <Shirt size={70} strokeWidth={1.3} />
              <span className={styles.scanMark} />
            </div>
            <span className={styles.ticketTitle}>Missing piece.</span>
            <span className={styles.ticketDetail}>
              Great style? Still in stock.
            </span>
            <span className={styles.barcode} />
            <span className={styles.ticketCode}>O F / 0 0 4 0 4</span>
          </div>
          <span className={styles.sticker}>
            KEEP
            <br />
            FYNDING <ArrowUpRight size={21} />
          </span>
          <span className={styles.artCaption}>
            A wrong turn. A fresh start.
          </span>
        </div>
      </main>

      <footer className={styles.footer}>
        <span>LOST PAGE. GOOD TASTE.</span>
        <p>
          See it. Fynd it. <span>Wear it.</span>
        </p>
      </footer>
    </div>
  );
}
