import { canonical, hash } from "./creator-reply.mjs";

// Both views use the same orthographic camera on the outer corner of the altar.
function drawCorner(canvas, rings) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("canvas");
  const project = ([x, y, z]) => [
    392 + ((x - 20) * 0.79 - (y - 3.5) * 0.61) * 168,
    278 + ((x - 20) * 0.22 + (y - 3.5) * 0.29 - z * 0.94) * 168,
  ];
  function face(vertices, color) {
    ctx.beginPath();
    vertices.map(project).forEach(([x, y], index) => {
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.fill();
    ctx.stroke();
  }
  const levels = rings.map(({ x, y, localZ: z }) => [
    [x[0], y[0], z],
    [x[1], y[0], z],
    [x[1], y[1], z],
    [x[0], y[1], z],
  ]);
  for (let i = 1; i < levels.length; i++) {
    const lower = levels[i - 1],
      upper = levels[i];
    const step = upper[2][1] - lower[2][1];
    const colors =
      step > 0.001
        ? ["#7d3c29", "#562b24"]
        : step < -0.001
          ? ["#e4a078", "#bf7957"]
          : ["#bc7558", "#94523b"];
    face([lower[2], lower[3], upper[3], upper[2]], colors[0]);
    face([lower[1], lower[2], upper[2], upper[1]], colors[1]);
  }
  face(levels.at(-1), "#e6af8d");
}

export async function showAltarDetail(container, json, t) {
  container.textContent = t("Loading comparison…", "正在加载对比…");
  const data = await json("/cases/huayan/evidence/measurements.json");
  if (
    (await hash(canonical(data))) !==
    "513e208432887e0a56bd610ae92c421675ac4725acca0d5a3e579c57054198ee"
  )
    throw Error("measurements");
  const versions = [
    [
      data.models.source,
      t("Original", "原作"),
      t("Straight altar edge", "佛坛台身原为直边"),
    ],
    [
      data.models.returned,
      t("Returned version", "交回的版本"),
      t("Recessed middle with stepped edges", "佛坛中段内收，形成分层边缘"),
    ],
  ];
  const figures = versions.map(([model, label, description]) => {
    const figure = document.createElement("figure");
    const canvas = document.createElement("canvas");
    canvas.width = 800;
    canvas.height = 460;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", description);
    drawCorner(canvas, model.rings);
    const caption = document.createElement("figcaption");
    caption.textContent = label;
    figure.append(canvas, caption);
    return figure;
  });
  container.replaceChildren(...figures);
}
