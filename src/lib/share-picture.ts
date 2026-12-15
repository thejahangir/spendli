import { getCategoryTheme } from "@/lib/category-theme";
import { budgetText, buildSheet, type ShareData } from "@/lib/past-months";
import { formatCurrency } from "@/lib/utils";
import type { BudgetJar, Expense, Profile } from "@/types/database";

const WIDTH = 1080;
const PAD = 64;
const FULL = WIDTH - 2 * PAD;
const ROW = 84;

/** Draws the summary. Always in light colours, so it reads well in any chat. */
export function drawSummary(data: ShareData): HTMLCanvasElement {
  const budgets = data.budgets.map((b) => ({
    name: b.name,
    amount: b.spent,
    colour: b.jar ? getCategoryTheme(b.name).color : "#919eab",
  }));
  const people = (data.people ?? [])
    .filter((p) => p.spent > 0)
    .map((p) => ({ name: p.name, amount: p.spent, colour: "#390099" }));
  const budget = budgetText(data.total, data.limit);
  const listHeight = (rows: number) => (rows ? 90 + rows * ROW : 0);

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height =
    400 +
    (budget ? 56 : 0) +
    listHeight(budgets.length) +
    listHeight(people.length) +
    110;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No picture");
  const font = getComputedStyle(document.body).fontFamily || "sans-serif";

  const write = (
    text: string,
    x: number,
    y: number,
    size: number,
    colour: string,
    { bold = false, right = false, max = FULL } = {}
  ) => {
    ctx.font = `${bold ? 600 : 400} ${size}px ${font}`;
    ctx.fillStyle = colour;
    ctx.textAlign = right ? "right" : "left";
    let shown = text;
    while (shown.length > 1 && ctx.measureText(shown).width > max) {
      shown = `${shown.replace(/…$/, "").slice(0, -1)}…`;
    }
    ctx.fillText(shown, x, y);
  };

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, WIDTH, canvas.height);
  ctx.fillStyle = "#390099";
  ctx.fillRect(0, 0, WIDTH, 190);
  write(data.homeName, PAD, 88, 48, "#ffffff", { bold: true });
  write(data.title, PAD, 142, 34, "#ffffff");

  write("Family spend", PAD, 262, 32, "#4b5563");
  write(formatCurrency(data.total), PAD, 346, 76, "#000000", { bold: true });
  let y = 400;
  if (budget) {
    write(budget, PAD, y, 32, "#000000");
    y += 56;
  }

  const list = (heading: string, rows: typeof budgets) => {
    if (!rows.length) return;
    y += 50;
    write(heading, PAD, y, 34, "#390099", { bold: true });
    y += 40;
    const most = Math.max(...rows.map((r) => r.amount));
    for (const row of rows) {
      write(row.name, PAD, y + 30, 32, "#000000", { max: 640 });
      write(formatCurrency(row.amount), WIDTH - PAD, y + 30, 32, "#000000", {
        bold: true,
        right: true,
      });
      ctx.fillStyle = "#eef2f6";
      ctx.fillRect(PAD, y + 46, FULL, 10);
      ctx.fillStyle = row.colour;
      ctx.fillRect(PAD, y + 46, Math.max(6, (row.amount / most) * FULL), 10);
      y += ROW;
    }
  };
  list("Where it went", budgets);
  list("Who spent", people);

  write("Made with Spendli", PAD, canvas.height - 44, 28, "#4b5563");
  return canvas;
}

export function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Opens the phone's share screen. Saves the picture where there is none. */
export async function sharePicture(
  data: ShareData,
  name: string
): Promise<"shared" | "saved"> {
  const canvas = drawSummary(data);
  const blob = await new Promise<Blob | null>((done) =>
    canvas.toBlob(done, "image/png")
  );
  if (!blob) throw new Error("No picture");
  const file = new File([blob], name, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return "shared";
    } catch (problem) {
      // The person closed the share screen
      if ((problem as Error).name === "AbortError") return "shared";
    }
  }
  saveFile(blob, name);
  return "saved";
}

/** Saves a file that Excel opens. */
export function saveSheet(
  name: string,
  spends: Expense[],
  jars: BudgetJar[],
  members: Profile[]
) {
  const sheet = buildSheet(
    spends,
    new Map(jars.map((j) => [j.id, j.name])),
    members
  );
  saveFile(new Blob([sheet], { type: "text/csv;charset=utf-8" }), `${name}.csv`);
}
