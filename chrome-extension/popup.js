const setup = document.querySelector("#setup");
const entry = document.querySelector("#entry");
const endpointInput = document.querySelector("#endpoint");
const passwordInput = document.querySelector("#password");
const status = document.querySelector("#status");
let endpoint = "";
let password = "";
let config = null;
let payment = "";

const byId = (id) => document.getElementById(id);
const storage = chrome.storage.local;

function showStatus(message, error = false) {
  status.textContent = message;
  status.classList.toggle("error", error);
}

async function request(path, options = {}) {
  const response = await fetch(`${endpoint.replace(/\/$/, "")}/api/${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${password}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json") ? await response.json() : null;
  if (!response.ok) throw new Error(data?.error || `Request failed (${response.status}).`);
  return data;
}

function localDateTime() {
  const date = new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function renderSubcategories() {
  const category = byId("category").value;
  const names = config.categories.find(({ name }) => name === category)?.subcategories || [];
  byId("subcategory").replaceChildren(...names.map((name) => new Option(name, name)));
}

function renderPayments() {
  const host = byId("payments");
  host.replaceChildren();
  for (const name of config.payment_types) {
    const label = document.createElement("label");
    const input = document.createElement("input");
    const text = document.createElement("span");
    input.type = "radio";
    input.name = "payment";
    input.value = name;
    input.checked = name === payment;
    input.addEventListener("change", () => { payment = name; });
    text.textContent = name;
    label.append(input, text);
    host.append(label);
  }
}

async function renderEntry() {
  config = await request("config");
  const { endpoint: savedEndpoint } = await storage.get("endpoint");
  endpointInput.value = savedEndpoint || endpoint;
  const accounts = config.account_types.map((name) => new Option(name, name));
  byId("account").replaceChildren(...accounts);
  const { account } = await storage.get("account");
  if (account && config.account_types.includes(account)) byId("account").value = account;
  const categories = config.categories.map(({ name, emoji }) => new Option(`${emoji} ${name}`, name));
  byId("category").replaceChildren(...categories);
  renderSubcategories();
  payment = config.payment_types.find((name) => name.toLowerCase() === "cash") || config.payment_types[0] || "";
  renderPayments();
  byId("date").value = localDateTime();
  byId("amount").value = "";
  byId("note").value = "";
  setup.hidden = true;
  entry.hidden = false;
  byId("amount").focus();
}

async function connect() {
  endpoint = endpointInput.value.trim().replace(/\/$/, "");
  password = passwordInput.value;
  if (!endpoint || !password) {
    showStatus("Enter the app URL and workspace password.", true);
    return;
  }
  let url;
  try {
    url = new URL(endpoint);
    if (url.protocol !== "https:") throw new Error();
  } catch {
    showStatus("Use your full HTTPS Vercel URL.", true);
    return;
  }
  const granted = await chrome.permissions.request({ origins: [`${url.origin}/*`] });
  if (!granted) {
    showStatus("Allow access to the Expense Manager URL to connect.", true);
    return;
  }
  byId("connect").disabled = true;
  showStatus("Connecting…");
  try {
    config = await request("config");
    await storage.set({ endpoint });
    await chrome.storage.session.set({ password });
    await renderEntry();
    showStatus("Connected.");
  } catch (error) {
    showStatus(error.message, true);
  } finally {
    byId("connect").disabled = false;
  }
}

async function save() {
  const amount = byId("amount").value.replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) {
    showStatus("Enter an amount greater than ₹0.", true);
    return;
  }
  if (!payment) {
    showStatus("Choose a payment type.", true);
    return;
  }
  const button = byId("save");
  button.disabled = true;
  showStatus("Saving…");
  const body = {
    amount,
    category: byId("category").value,
    sub_category: byId("subcategory").value,
    note: byId("note").value.trim(),
    account_type: byId("account").value,
    payment_type: payment,
    date: new Date(byId("date").value).toISOString(),
    request_key: crypto.randomUUID(),
  };
  try {
    await request("expenses", { method: "POST", body: JSON.stringify(body) });
    await storage.set({ account: body.account_type });
    byId("amount").value = "";
    byId("note").value = "";
    byId("date").value = localDateTime();
    byId("amount").focus();
    showStatus(`₹${Number(amount).toFixed(2)} saved. Ready for the next expense.`);
  } catch (error) {
    showStatus(error.message, true);
  } finally {
    button.disabled = false;
  }
}

async function initialize() {
  const [{ endpoint: savedEndpoint }, { password: savedPassword }] = await Promise.all([
    storage.get("endpoint"), chrome.storage.session.get("password"),
  ]);
  endpoint = savedEndpoint || "";
  password = savedPassword || "";
  endpointInput.value = endpoint;
  if (endpoint && password) {
    try {
      await renderEntry();
      return;
    } catch {
      await chrome.storage.session.remove("password");
    }
  }
  setup.hidden = false;
}

for (const key of ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "⌫"]) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = key;
  button.addEventListener("click", () => {
    const input = byId("amount");
    const next = key === "⌫" ? input.value.slice(0, -1) : `${input.value}${key}`;
    if (/^\d{0,10}(\.\d{0,2})?$/.test(next.replace(",", "."))) input.value = next.replace(",", ".");
  });
  byId("keypad").append(button);
}

byId("category").addEventListener("change", renderSubcategories);
byId("account").addEventListener("change", (event) => storage.set({ account: event.target.value }));
byId("connect").addEventListener("click", connect);
byId("save").addEventListener("click", save);
byId("settings").addEventListener("click", async () => {
  await chrome.storage.session.remove("password");
  password = "";
  entry.hidden = true;
  setup.hidden = false;
  passwordInput.focus();
});
byId("open-app").addEventListener("click", async () => {
  if (!endpoint) return showStatus("Connect your workspace first.", true);
  await chrome.tabs.create({ url: endpoint });
});

initialize();
