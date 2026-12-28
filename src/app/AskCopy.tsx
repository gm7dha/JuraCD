import { doneAsking } from "../services/store";
import { CopySheet } from "./CopySheet";

/** Asks about a CD that has just gone on the shelf. It's there already, so all of this can be skipped. */
export const AskCopy = ({ id }: { id: string }) => <CopySheet id={id} above="Added to your library" onSaved={doneAsking} onSkip={doneAsking} onClose={doneAsking} />;
