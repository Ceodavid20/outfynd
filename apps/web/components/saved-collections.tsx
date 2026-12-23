"use client";

import { useState } from "react";
import { FolderPlus, LockKeyhole, Plus, Settings, Trash2 } from "lucide-react";
import { useApp } from "./context";
import { CheckLabel, Field, Modal, Primary } from "./ui";

export default function SavedCollections({
  selectedId,
  onSelect,
  organiseLookId,
  onCloseOrganise,
}: {
  selectedId: string;
  onSelect: (id: string) => void;
  organiseLookId: string | null;
  onCloseOrganise: () => void;
}) {
  const { data, send, busy, signIn, go } = useApp();
  const [dialog, setDialog] = useState<
    "create" | "manage" | "add" | "delete" | null
  >(null);
  const collection = data.collections.find((item) => item.id === selectedId);
  const savedLooks = data.looks.filter((look) => data.saved.includes(look.id));
  const organisedLook = data.looks.find((look) => look.id === organiseLookId);
  const canOrganise =
    !data.user || ["buyer", "creator"].includes(data.user.role);
  if (!canOrganise) return null;

  function create() {
    if (!data.user) {
      signIn();
      return;
    }
    onCloseOrganise();
    setDialog("create");
  }

  return (
    <>
      <section
        className="saved-collections"
        aria-label="Your private collections"
      >
        <div className="between">
          <span className="collection-privacy">
            <LockKeyhole size={13} />
            Only you can see your collections
          </span>
          <button type="button" className="text-button" onClick={create}>
            <Plus size={15} />
            New collection
          </button>
        </div>
        <nav className="collection-tabs" aria-label="Saved look collections">
          <button
            className="chip"
            aria-pressed={!selectedId}
            onClick={() => onSelect("")}
          >
            All saved <span>{savedLooks.length}</span>
          </button>
          {data.collections.map((item) => (
            <button
              key={item.id}
              className="chip"
              aria-pressed={selectedId === item.id}
              onClick={() => onSelect(item.id)}
            >
              {item.name}
              <span>{item.lookIds.length}</span>
            </button>
          ))}
        </nav>
        {collection && (
          <div className="collection-heading">
            <h2>{collection.name}</h2>
            <div>
              <button className="text-button" onClick={() => setDialog("add")}>
                <FolderPlus size={15} />
                Add looks
              </button>
              <button
                className="text-button"
                onClick={() => setDialog("manage")}
              >
                <Settings size={15} />
                Edit collection
              </button>
            </div>
          </div>
        )}
      </section>

      {(dialog === "create" || (dialog === "manage" && collection)) && (
        <Modal
          title={
            dialog === "create" ? "New private collection" : "Edit collection"
          }
          onClose={() => setDialog(null)}
        >
          <p className="muted">
            A place for the looks you want to come back to.
          </p>
          <form
            key={dialog + selectedId}
            onSubmit={async (event) => {
              event.preventDefault();
              const name = String(
                new FormData(event.currentTarget).get("name") || "",
              );
              const result = await send(
                dialog === "create"
                  ? { action: "createCollection", name }
                  : { action: "renameCollection", id: collection!.id, name },
              );
              if (result?.id) {
                setDialog(null);
                onSelect(result.id);
              }
            }}
          >
            <Field label="Collection name">
              <input
                name="name"
                required
                minLength={1}
                maxLength={60}
                defaultValue={dialog === "manage" ? collection?.name : ""}
                placeholder="Weekend fits"
                autoFocus
              />
            </Field>
            <Primary type="submit">
              {dialog === "create" ? "Create collection" : "Save name"}
            </Primary>
          </form>
          {dialog === "manage" && (
            <button
              className="text-button danger-link"
              onClick={() => setDialog("delete")}
            >
              <Trash2 size={15} />
              Delete collection
            </button>
          )}
        </Modal>
      )}

      {dialog === "delete" && collection && (
        <Modal
          title="Delete this collection?"
          onClose={() => setDialog("manage")}
        >
          <p>Delete “{collection.name}”? Your looks stay in All saved.</p>
          <Primary
            onClick={async () => {
              if (
                await send({ action: "deleteCollection", id: collection.id })
              ) {
                setDialog(null);
                onSelect("");
              }
            }}
          >
            Delete collection
          </Primary>
          <button className="text-button" onClick={() => setDialog("manage")}>
            Keep collection
          </button>
        </Modal>
      )}

      {dialog === "add" && collection && (
        <Modal
          title={"Looks for " + collection.name}
          onClose={() => setDialog(null)}
        >
          <p className="small-note">
            Choose from your saved looks. Removing a look here keeps it in All
            saved.
          </p>
          <div className="collection-look-picker">
            {savedLooks.map((look) => (
              <CheckLabel
                key={look.id}
                checked={collection.lookIds.includes(look.id)}
                disabled={busy}
                onChange={() =>
                  void send({
                    action: "collectLook",
                    collectionId: collection.id,
                    lookId: look.id,
                    include: !collection.lookIds.includes(look.id),
                  })
                }
              >
                <img src={look.image} alt="" />
                <span>
                  <b>{look.title}</b>
                  <small>
                    {look.creator} · {look.style}
                  </small>
                </span>
              </CheckLabel>
            ))}
          </div>
          {!savedLooks.length && (
            <>
              <p className="muted">Save a look first, then add it here.</p>
              <button
                className="secondary"
                onClick={() => {
                  setDialog(null);
                  go("/explore");
                }}
              >
                Explore looks
              </button>
            </>
          )}
          <Primary onClick={() => setDialog(null)}>Done</Primary>
        </Modal>
      )}

      {organisedLook && (
        <Modal title="Organise saved look" onClose={onCloseOrganise}>
          <p className="muted">
            {organisedLook.title} · {organisedLook.creator}
          </p>
          <div className="collection-membership-picker">
            {data.collections.map((item) => (
              <CheckLabel
                key={item.id}
                checked={item.lookIds.includes(organisedLook.id)}
                disabled={busy}
                onChange={() =>
                  void send({
                    action: "collectLook",
                    collectionId: item.id,
                    lookId: organisedLook.id,
                    include: !item.lookIds.includes(organisedLook.id),
                  })
                }
              >
                {item.name}
              </CheckLabel>
            ))}
          </div>
          {!data.collections.length && (
            <p className="small-note">
              Create your first private collection to group your favourite
              looks.
            </p>
          )}
          <button className="text-button" onClick={create}>
            <Plus size={15} />
            New collection
          </button>
          <Primary onClick={onCloseOrganise}>Done</Primary>
        </Modal>
      )}
    </>
  );
}
