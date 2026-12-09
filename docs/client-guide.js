export const clients = { codex: "Codex", "claude-code": "Claude Code", "claude-desktop": "Claude Desktop", workbuddy: "WorkBuddy", "grok-bot": "Grok Bot" };
const fromUrl = new URLSearchParams(location.search).get("client");
let previous;
try { previous = sessionStorage.getItem("recite-client"); } catch {}
let client = Object.hasOwn(clients, fromUrl) ? fromUrl : Object.hasOwn(clients, previous) ? previous : "codex";
export const chosenClient = () => client;
export function chooseClient(value) {
  if (!Object.hasOwn(clients, value)) return;
  client = value;
  try { sessionStorage.setItem("recite-client", value); } catch {}
}
export function clientOptions() {
  return Object.entries(clients).map(([key, label]) => '<option value="' + key + '"' + (key === client ? ' selected' : '') + '>' + label + '</option>').join('');
}

export function showInstall({ element, t, at, github }) {
  document.title = t("Connect your agent", "接入你的 Agent") + " — ReCite";
  const release = github + "/releases/tag/v0.4.1";
  const download = '<a href="' + release + '">' + t("Download the release ZIP", "下载公开发行包") + ' ↗</a>';
  const sample = t("Find a particle portal for a game. Show me its creator, version and terms before generating anything.", "给我的游戏找一个粒子传送门。先让我看作者、版本和使用条件。");
  const command = "node plugins/recite/scripts/client-config.mjs " + client;
  const pre = value => '<pre><code>' + value + '</code></pre>';
  let instructions;
  if (client === "codex") {
    instructions = '<li>' + t("Install the plugin with Codex CLI.", "在 Codex CLI 中安装插件。") +
      pre("codex plugin marketplace add renyuxin6666-tech/digbuild-recite\ncodex plugin add recite@digbuild-recite-public") + '</li><li>' +
      t("Open a new project chat. Search works immediately. Bind a project when you want to save a result.", "新开项目对话即可检索。需要生成成果时，再绑定你选定的项目。") + '</li>';
  } else if (client === "claude-code") {
    instructions = '<li>' + t("Run these commands in your terminal.", "在终端依次运行以下命令。") +
      pre("claude plugin marketplace add renyuxin6666-tech/digbuild-recite\nclaude plugin install recite@digbuild-recite-public") + '</li><li>' +
      t("Open Claude Code and use /mcp to check that ReCite is connected. Then try the request below.", "新开 Claude Code 会话，输入 /mcp 查看 ReCite 的连接状态，再试试下面的问题。") + '</li>';
  } else if (client === "claude-desktop") {
    const bundle = github + "/releases/download/v0.4.1/recite-claude-desktop.mcpb";
    instructions = '<li><a class="action" href="' + bundle + '">' + t("Download ReCite for Claude Desktop", "下载 Claude 桌面扩展") + ' ↓</a></li><li>' +
      t("Open the .mcpb file with Claude Desktop and choose Install. Leave both optional paths empty to browse.", "用 Claude 桌面版打开 .mcpb 文件，点「安装」。只想找作品时，两个可选路径都可以留空。") + '</li><li>' +
      t("Start a new chat. To save a result, choose a project folder in the extension settings.", "新开对话。需要保存成果时，在扩展设置中选一个项目文件夹。") + '</li>';
  } else if (client === "workbuddy") {
    instructions = '<li>' + download + t(". Extract it on this computer. From its top directory, print your connector settings.", "，解压到这台电脑。在解压目录运行下面的命令，得到这台电脑的连接配置。") + pre(command) +
      '</li><li>' + t("In WorkBuddy’s connector settings, open Add MCP. Add the printed recite entry under mcpServers alongside existing entries. Save and confirm the new connector.", "在 WorkBuddy 的连接器设置中打开「添加 MCP」。将输出的 recite 条目加入 mcpServers，保留原有条目。保存后确认启用连接器。") + '</li>';
  } else {
    instructions = '<li>' + t("On the Bot’s cloud computer, get the tagged public plugin and print its command settings.", "让 Bot 在它的云电脑上取得固定版本的公开插件，并生成这台云电脑自己的配置。") +
      pre("git clone --depth 1 --branch v0.4.1 https://github.com/renyuxin6666-tech/digbuild-recite.git recite-0.4.1\ncd recite-0.4.1\n" + command) + '</li><li>' +
      t("In Grok Bot, open Connect apps → Add a custom connector → Command. Name it ReCite. Enter the printed command and each argument in order, then choose Add plugin. This command connector is shared with your other Bots.", "在 Grok Bot 打开 Connect apps → Add a custom connector → Command。填入名称 ReCite、输出的 command 和依次排列的 args，选择 Add plugin。这个命令连接器可供你账号里的其他 Bot 使用。") + '</li>';
  }
  const links = Object.entries(clients).map(([id,label]) => '<a href="?client=' + id + '&amp;lang=' + t("en","zh") + '"' + (client === id ? ' aria-current="page"' : '') + '>' + label + '</a>').join('');
  element.innerHTML = '<article class="reading"><h1>' + t("Connect your agent", "接入你的 Agent") + '</h1><p>' + t("Use an existing work in your next project. Start by finding one.", "让你的 Agent 给手头的任务找一件能用的作品。") + '</p><nav class="client-links" aria-label="' + t("Choose your client", "选择客户端") + '">' + links + '</nav><section><h2>' +
    clients[client] + '</h2><p>' + (client === "claude-desktop" ? t("Use the Claude desktop app for macOS or Windows.", "适用于 macOS 和 Windows 的 Claude 桌面应用。") : client === "grok-bot" ? t("Run Node.js 20+ on the Bot’s cloud computer. This first search uses public declarations. Your desktop model stays on your computer.", "运行位置是 Bot 的云电脑，需有 Node.js 20 或更新版本。第一次检索只读公开作品说明，桌面上的模型可以留在本机。") : t("Requires Node.js 20+ on your computer. The first search only reads public declarations.", "这台电脑需要 Node.js 20 或更新版本。第一次检索只读公开作品说明。")) +
    '</p><ol>' + instructions + '</ol></section><section><h2>' + t("Your first request", "试着问一句") + '</h2><blockquote>' + sample + '</blockquote><p>' +
    t("Look for Orbital Echo and its version fingerprint. To generate a game or web result, bind a project on the same computer as the connector.", "在结果中找到「星环回响」及版本指纹。需要生成游戏或网页动效时，在连接器所在电脑绑定项目目录。") + '</p><a href="' + github + '/blob/v0.4.1/guides/install.md">' + t("Project setup and troubleshooting", "项目绑定与排错") + ' ↗</a> · <a href="' + at("/studio/" + t("en.html","")) + '">' + t("Try the effect", "试玩动效") + ' →</a></section></article>';
  for (const link of element.querySelectorAll(".client-links a")) {
    link.addEventListener("click", () => chooseClient(new URL(link.href).searchParams.get("client")));
  }
}
