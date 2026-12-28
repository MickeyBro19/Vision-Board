import { toPng } from "html-to-image";
import { jsPDF } from "jspdf";

type ExportCard = {
  id: string;
  date: string;
  title: string;
  subtitle: string;
  description: string;
  completed: boolean;
  tags: string[];
  color: string;
  parentId?: string;
};
type ExportBoard = { year: number; heading: string; cards: ExportCard[] };
type ExportJourney = { name: string; boards: ExportBoard[] };

const ink = "#292a27";
const muted = "#77776e";
const paper = "#f3efe6";

function makeElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  styles: Partial<CSSStyleDeclaration> = {},
  text?: string,
) {
  const element = document.createElement(tag);
  Object.assign(element.style, styles);
  if (text !== undefined) element.textContent = text;
  return element;
}

function buildBoard(board: ExportBoard, journeyName: string) {
  const section = makeElement("section", {
    boxSizing: "border-box",
    width: "1400px",
    minHeight: "900px",
    padding: "64px 72px",
    background: paper,
    color: ink,
    fontFamily: "Arial, sans-serif",
  });
  section.append(
    makeElement("div", {
      fontSize: "15px", fontWeight: "700", letterSpacing: "3px",
      color: muted, textTransform: "uppercase", marginBottom: "18px",
    }, journeyName),
    makeElement("h1", {
      fontFamily: "Georgia, serif", fontSize: "48px", fontWeight: "400",
      lineHeight: "1.15", margin: "0 0 12px",
    }, board.heading),
    makeElement("p", {
      color: muted, fontSize: "16px", margin: "0 0 34px",
    }, `${board.year} · ${board.cards.length} visions · ${board.cards.filter(card => card.completed).length} realised`),
  );

  const grid = makeElement("div", {
    display: "grid",
    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
    gap: "22px",
    alignItems: "start",
  });
  const cardTitles = new Map(board.cards.map(card => [card.id, card.title]));
  for (const card of board.cards) {
    const tile = makeElement("article", {
      boxSizing: "border-box",
      padding: "25px 26px 22px",
      minHeight: "210px",
      background: card.color || "#f4d7a1",
      border: "1px solid #00000012",
      borderRadius: "5px",
      boxShadow: "0 8px 20px #413b2b18",
      breakInside: "avoid",
      overflowWrap: "anywhere",
    });
    tile.append(
      makeElement("div", {
        fontSize: "11px", letterSpacing: "1.5px", color: "#59594f",
        textTransform: "uppercase", marginBottom: "17px",
      }, card.date ? new Date(card.date + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "Someday"),
      makeElement("h2", {
        fontFamily: "Georgia, serif", fontSize: "27px", lineHeight: "1.15",
        fontWeight: "600", margin: "0 0 9px", color: ink,
      }, card.title),
    );
    if (card.subtitle) tile.append(makeElement("h3", {
      fontSize: "15px", margin: "0 0 10px", color: "#5c5a50",
    }, card.subtitle));
    if (card.description) tile.append(makeElement("p", {
      whiteSpace: "pre-wrap", fontSize: "14px", lineHeight: "1.6",
      color: "#56574f", margin: "10px 0 16px",
    }, card.description));
    if (card.parentId && cardTitles.has(card.parentId)) {
      tile.append(makeElement("p", {
        fontSize: "12px", color: "#5d6b5b", margin: "12px 0",
      }, `↳ Linked to ${cardTitles.get(card.parentId)}`));
    }
    if (card.tags.length) tile.append(makeElement("p", {
      fontSize: "12px", lineHeight: "1.6", color: "#595d51",
      margin: "12px 0",
    }, card.tags.map(tag => `#${tag}`).join("   ")));
    tile.append(makeElement("div", {
      marginTop: "20px", paddingTop: "12px",
      borderTop: "1px solid #00000018", fontSize: "12px",
      fontWeight: "700", color: card.completed ? "#42664b" : "#8a6848",
    }, card.completed ? "✓ Completed" : "· In progress"));
    grid.append(tile);
  }
  if (!board.cards.length) {
    grid.append(makeElement("p", {
      color: muted, fontSize: "18px", padding: "24px 0",
    }, "No visions added to this year yet."));
  }
  section.append(grid);
  return section;
}

function createExportStage(journey: ExportJourney) {
  const stage = makeElement("div", {
    position: "fixed",
    left: "-20000px",
    top: "0",
    width: "1400px",
    zIndex: "-1",
    background: paper,
  });
  stage.append(...journey.boards.map(board => buildBoard(board, journey.name)));
  document.body.append(stage);
  return stage;
}

function downloadDataUrl(dataUrl: string, filename: string) {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
}

function safeFilename(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "vision-board";
}

export async function exportJourneyAsPng(journey: ExportJourney) {
  const stage = createExportStage(journey);
  try {
    await document.fonts.ready;
    const dataUrl = await toPng(stage, {
      pixelRatio: 2,
      backgroundColor: paper,
      cacheBust: true,
    });
    downloadDataUrl(dataUrl, `${safeFilename(journey.name)}-all-years.png`);
  } finally {
    stage.remove();
  }
}

export async function exportJourneyAsPdf(journey: ExportJourney) {
  const stage = createExportStage(journey);
  try {
    await document.fonts.ready;
    const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    for (let index = 0; index < journey.boards.length; index += 1) {
      const boardElement = stage.children[index] as HTMLElement;
      const dataUrl = await toPng(boardElement, {
        pixelRatio: 2,
        backgroundColor: paper,
        cacheBust: true,
      });
      if (index > 0) pdf.addPage("a4", "landscape");
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const image = pdf.getImageProperties(dataUrl);
      const scale = Math.min(pageWidth / image.width, pageHeight / image.height);
      const width = image.width * scale;
      const height = image.height * scale;
      pdf.addImage(dataUrl, "PNG", (pageWidth - width) / 2, (pageHeight - height) / 2, width, height);
    }
    pdf.save(`${safeFilename(journey.name)}-all-years.pdf`);
  } finally {
    stage.remove();
  }
}
