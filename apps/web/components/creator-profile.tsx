"use client";
import { useId, useState } from "react";
import {
  ArrowUpRight,
  Bookmark,
  Flag,
  MapPin,
  Repeat2,
  ShieldOff,
} from "lucide-react";
import { type Look } from "@outfynd/domain";
import { useApp } from "./context";
import { Header, Empty, Modal, Primary, Field, IconButton } from "./ui";
import PriceTicket from "./price-ticket";

export function RepostEditor({
  look,
  onClose,
}: {
  look: Look;
  onClose: () => void;
}) {
  const { data, send, go, signIn } = useApp();
  const creator = data.creators.find(
    (profile) => profile.id === look.creatorId,
  );
  return (
    <Modal title="Repost with original credit" onClose={onClose}>
      <div className="repost-preview">
        <img src={look.image} alt={look.title} />
        <div>
          <h3>{look.title}</h3>
          <p>
            Original look by <b>{creator?.name || look.creator}</b>
          </p>
          <p className="small-note">
            The original photo, product tags and creator credit stay attached.
            Eligible earnings go to the original creator.
          </p>
        </div>
      </div>
      {!data.user ? (
        <Primary
          onClick={() => {
            onClose();
            signIn();
          }}
        >
          Sign in to repost
        </Primary>
      ) : data.user.role === "buyer" ? (
        <Primary onClick={() => void send({ action: "becomeCreator" })}>
          Become a creator to repost
        </Primary>
      ) : data.user.role !== "creator" ? (
        <p className="small-note">
          Use your shopper or creator account to share looks.
        </p>
      ) : (
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            const result = await send({
              action: "repostLook",
              lookId: look.id,
              caption: String(
                new FormData(event.currentTarget).get("caption") || "",
              ),
            });
            if (result) {
              onClose();
              go("/creators/" + data.user!.id);
            }
          }}
        >
          <Field label="Your repost note (optional)">
            <textarea
              name="caption"
              maxLength={250}
              placeholder="What you love about this look"
            />
          </Field>
          <Primary type="submit">
            <Repeat2 size={19} />
            Publish attributed repost
          </Primary>
        </form>
      )}
    </Modal>
  );
}

export default function CreatorPage({ id }: { id: string }) {
  const priceId = useId();
  const { data, send, go } = useApp();
  const [tab, setTab] = useState<"originals" | "reposts">("originals"),
    [block, setBlock] = useState(false);
  const profile = data.creators.find((creator) => creator.id === id),
    self = data.user?.id === id;
  const posts = data.looks.filter((look) =>
    tab === "originals"
      ? look.creatorId === id && !look.originalId
      : look.originalId && look.postedById === id,
  );
  if (!profile)
    return (
      <>
        <Header title="Creator" back />
        <Empty
          title="Creator unavailable"
          detail="This profile may be blocked or unavailable."
        />
      </>
    );
  return (
    <>
      <Header title="Creator" back />
      <div className="page-scroll creator-page">
        <section className="creator-hero">
          {profile.image ? (
            <span
              className="creator-portrait"
              role="img"
              aria-label={profile.name + "’s outfit portrait"}
              style={{
                backgroundImage: `url(${profile.image})`,
                backgroundPosition: `${(profile.face?.[0] || 0.5) * 100}% 2%`,
              }}
            />
          ) : (
            <span className="creator-portrait monogram">{profile.name[0]}</span>
          )}
          <div>
            <span className="eyebrow">STYLE, STRAIGHT FROM THE SOURCE</span>
            <h2>{profile.name}</h2>
            <p className="creator-city">
              <MapPin size={14} />
              {profile.city}
            </p>
            {profile.bio && <p className="creator-bio">{profile.bio}</p>}
            <div className="creator-styles">
              {profile.styles.map((style) => (
                <span className="chip" key={style}>
                  {style}
                </span>
              ))}
            </div>
          </div>
        </section>
        <div className="creator-stats">
          <div>
            <b>{profile.lookCount}</b>
            <span>Original looks</span>
          </div>
          <div>
            <b>{profile.repostCount}</b>
            <span>Reposts</span>
          </div>
          <div>
            <b>{profile.followerCount}</b>
            <span>Followers</span>
          </div>
        </div>
        <div className="creator-profile-actions">
          {self ? (
            <button className="secondary" onClick={() => go("/profile")}>
              Edit your profile
              <ArrowUpRight size={16} />
            </button>
          ) : (
            <>
              <button
                className="secondary"
                aria-pressed={data.following.includes(id)}
                onClick={() =>
                  void send({
                    action: "social",
                    kind: "following",
                    targetId: id,
                  })
                }
              >
                {data.following.includes(id)
                  ? "Following"
                  : "Follow " + profile.name}
              </button>
              <button
                className="text-button"
                onClick={() =>
                  void send({
                    action: "ticket",
                    type: "Report profile",
                    targetId: id,
                    reason:
                      "Please review this public creator profile for policy compliance.",
                  })
                }
              >
                <Flag size={14} />
                Report
              </button>
              <button className="text-button" onClick={() => setBlock(true)}>
                <ShieldOff size={14} />
                Block
              </button>
            </>
          )}
        </div>
        <div className="creator-post-tabs">
          <button
            className="chip"
            aria-pressed={tab === "originals"}
            onClick={() => setTab("originals")}
          >
            Original looks
          </button>
          <button
            className="chip"
            aria-pressed={tab === "reposts"}
            onClick={() => setTab("reposts")}
          >
            Attributed reposts
          </button>
        </div>
        {posts.length ? (
          <div className="creator-look-grid">
            {posts.map((look) => (
              <article className="look-tile" key={look.id}>
                <button
                  className="tile-open"
                  aria-label={"Shop " + look.title}
                  aria-describedby={`${priceId}-${look.id}`}
                  onClick={() => go("/look/" + look.id)}
                >
                  <span className="tile-photo">
                    <img src={look.image} alt={look.title} loading="lazy" />
                    <PriceTicket
                      id={`${priceId}-${look.id}`}
                      amount={look.total}
                      label="Look subtotal"
                    />
                  </span>
                  <div className="tile-caption">
                    <span>
                      {look.title}
                      <ArrowUpRight size={15} />
                    </span>
                    {look.originalId && (
                      <small>
                        Original by{" "}
                        {data.creators.find((c) => c.id === look.creatorId)
                          ?.name || look.creator}
                      </small>
                    )}
                  </div>
                </button>
                <IconButton
                  label={"Save " + look.title}
                  pressed={data.saved.includes(look.id)}
                  className={data.saved.includes(look.id) ? "is-saved" : ""}
                  onClick={() =>
                    void send({
                      action: "social",
                      kind: "saved",
                      targetId: look.id,
                    })
                  }
                >
                  <Bookmark size={21} />
                </IconButton>
              </article>
            ))}
          </div>
        ) : (
          <div className="creator-empty">
            <Repeat2 size={25} />
            <h3>
              {tab === "originals" ? "No original looks yet" : "No reposts yet"}
            </h3>
            <p>
              {self
                ? "Share your style from Post a look, or repost a look that inspires you."
                : "Check back for more from this creator."}
            </p>
            {self && (
              <button className="text-button" onClick={() => go("/post")}>
                Post an original look
                <ArrowUpRight size={15} />
              </button>
            )}
          </div>
        )}
        {tab === "reposts" &&
          posts.map(
            (look) =>
              look.repostCaption && (
                <p className="repost-note" key={look.id}>
                  <b>{look.title}</b>
                  {look.repostCaption}
                </p>
              ),
          )}
      </div>
      {block && (
        <Modal
          title={"Block " + profile.name + "?"}
          onClose={() => setBlock(false)}
        >
          <p>
            Their looks and reposts will be hidden from your discovery. You can
            unblock them from your account settings.
          </p>
          <Primary
            onClick={async () => {
              if (
                await send({ action: "social", kind: "blocked", targetId: id })
              ) {
                setBlock(false);
                go("/explore");
              }
            }}
          >
            Block creator
          </Primary>
          <button className="text-button" onClick={() => setBlock(false)}>
            Cancel
          </button>
        </Modal>
      )}
    </>
  );
}
