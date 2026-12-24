// A button of the phone's browser, drawn inside a sentence ("tap ⋮"). An icon, not a character: our
// font has no "⋮" or "↓", so each device would draw them its own way and at its own height.

import DownloadIcon from "@mui/icons-material/Download";
import MoreVertIcon from "@mui/icons-material/MoreVert";

const PICTURES = {
  menu: { Icon: MoreVertIcon, name: "the menu (three dots)" },
  download: { Icon: DownloadIcon, name: "a down arrow" },
};

export function ButtonPicture({ of }: { of: keyof typeof PICTURES }) {
  const { Icon, name } = PICTURES[of];
  // As tall as the words around it, so it never makes its line taller.
  return <Icon titleAccess={name} sx={{ fontSize: "1.2em", width: "0.9em", height: "1em", verticalAlign: "-0.22em" }} />;
}
