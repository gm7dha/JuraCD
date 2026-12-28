import { setCover } from "../model/library";
import { editionCover, refetchCover } from "../services/covers";
import { editionsWithCovers } from "../services/musicbrainz";
import { albumIn, change, usePhoto, useStore } from "../services/store";
import { ChoosePicture } from "./ChoosePicture";

/** Choosing an album's cover: their own photo, or one from another edition of it. */
export function ChooseCover({ id, onClose }: { id: string; onClose: () => void }) {
  const album = useStore((s) => albumIn(s, id));
  if (!album) return null;
  /** One typed in by hand has nothing to look for. */
  const online = !id.startsWith("own-");
  const changed = !!(album.photo || album.cover);
  const usual = () => {
    if (changed) change((l) => setCover(l, id, {}, Date.now()));
    void refetchCover(album);
  };
  return (
    <ChoosePicture
      what="covers"
      find={online ? () => editionsWithCovers(id).then((all) => all.map((e) => ({ id: e.id, url: editionCover(e.id, 250), name: `Cover from ${[e.country, e.date].filter(Boolean).join(", ") || "another edition"}` }))) : null}
      chosen={album.photo ? undefined : album.cover}
      onChoose={(cover) => change((l) => setCover(l, id, { cover }, Date.now()))}
      onOwn={(photo) => usePhoto(id, photo)}
      usual={online ? { name: changed ? "Use the usual cover" : "Look for the cover again", go: usual } : undefined}
      onClose={onClose}
    />
  );
}
