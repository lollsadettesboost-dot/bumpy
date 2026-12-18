"use strict";

const errorBox = document.querySelector("#error");

async function action(button, path, body = {}) {
    if (button.disabled) return;
    if (button.dataset.confirm && !window.confirm(button.dataset.confirm)) return;
    button.disabled = true;
    errorBox.textContent = "";
    try {
        const response = await fetch(path, {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(10000),
        });
        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(typeof data.detail === "string" ? data.detail : "Controlla i campi e riprova.");
        }
        location.assign(path === "/reminders/api/logout" ? "/reminders/login" : "/reminders/dashboard");
    } catch (error) {
        errorBox.textContent = error.message || "Operazione non riuscita.";
        button.disabled = false;
    }
}
for (const time of document.querySelectorAll("time[data-stamp]")) {
    const stamp = new Date(Number(time.dataset.stamp) * 1000);
    time.dateTime = stamp.toISOString();
    time.textContent = stamp.toLocaleString("it");
}
for (const button of document.querySelectorAll("[data-action]")) {
    button.addEventListener("click", () => action(button, button.dataset.action));
}
const form = document.querySelector("#schedule");
if (form) {
    const updateInterval = () => {
        form.elements.interval_minutes.min = form.elements.listing.value === "DISBOARD" ? 120 : 15;
    };
    form.elements.listing.addEventListener("change", updateInterval);
    updateInterval();
    form.addEventListener("submit", event => {
        event.preventDefault();
        const data = Object.fromEntries(new FormData(form));
        data.interval_minutes = Number(data.interval_minutes);
        action(form.querySelector("button"), "/reminders/api/schedules", data);
    });
}
