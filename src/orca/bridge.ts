// Orca bridge. Craft Flow's UI was written for MCP Apps (ui:// + app.callServerTool).
// Orca panels have no MCP channel, so we use the UI's existing mock-bridge seam and route
// every tool call through the plugin worker (orca.plugin.request -> worker -> MCP server).
const orca = (window as any).orca;
const root = document.documentElement;
const themeOf = () => (root.classList.contains("light") ? "light" : "dark");

(window as any).__CRAFT_FLOW_MOCK__ = {
  theme: themeOf(),
  locale: orca?.locale,
  capabilities: { message: false, updateModelContext: false },
  callServerTool: (name: string, args?: Record<string, unknown>) =>
    orca.plugin.request("tool.call", { name, arguments: args ?? {} }, { timeoutMs: 120_000 }),
};

root.setAttribute("data-theme", themeOf());
orca?.on?.("theme", () => root.setAttribute("data-theme", themeOf()));
