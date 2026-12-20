let allPets = [];
let currentFilter = "all";
let chartInstance = null;

const MONTH_NAMES = {
  "01": "Jan", "02": "Feb", "03": "Mar", "04": "Apr",
  "05": "May", "06": "Jun", "07": "Jul", "08": "Aug",
  "09": "Sep", "10": "Oct", "11": "Nov", "12": "Dec"
};

function getEntryMonth(entry) {
  if (entry.month) return entry.month;
  if (typeof entry.date === "string") {
    if (entry.date.includes("/")) {
      const parts = entry.date.split("/");
      if (parts.length === 2) {
        const monthNum = parts[1].trim().padStart(2, "0");
        if (MONTH_NAMES[monthNum]) return MONTH_NAMES[monthNum];
      }
    }
    for (const name of Object.values(MONTH_NAMES)) {
      if (new RegExp(`\\b${name}\\b`, "i").test(entry.date)) return name;
    }
  }
  return null;
}

const cardsGrid = document.getElementById("cardsGrid");
const searchInput = document.getElementById("searchInput");
const filterButtons = document.querySelectorAll(".filter-btn");
const pages = document.querySelectorAll(".page");
const navLinks = document.querySelectorAll(".nav-link");
const petDetailContent = document.getElementById("petDetailContent");

function showPage(pageName, updateHash = true) {
  pages.forEach((p) => p.classList.remove("active"));
  navLinks.forEach((link) => link.classList.remove("active"));

  if (pageName.startsWith("pet-")) {
    const petId = pageName.replace("pet-", "");
    const pet = allPets.find((p) => p.id === petId);
    if (pet) {
      renderPetDetail(pet);
      document.getElementById("page-pet").classList.add("active");
      const radarLink = document.querySelector('.nav-link[data-page="radar"]');
      if (radarLink) radarLink.classList.add("active");
      if (updateHash) window.location.hash = `pet-${petId}`;
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
  }

  const targetPage = document.getElementById(`page-${pageName}`) || document.getElementById("page-home");
  const validName = targetPage.id.replace("page-", "");
  targetPage.classList.add("active");

  const activeLink = document.querySelector(`.nav-link[data-page="${validName}"]`);
  if (activeLink) activeLink.classList.add("active");

  if (updateHash) {
    window.location.hash = validName;
  }

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderPetDetail(pet) {
  const history = Array.isArray(pet.history) ? pet.history : [];
  const hasHistory = history.length > 0;
  const lineColor = pet.severity === "high" ? "#ef4444" : "#f59e0b";
  const variant = pet.variant || "Regular";
  const source = pet.source || "AMVGG";

  const months = [];
  history.forEach((entry) => {
    const m = getEntryMonth(entry);
    if (m && !months.includes(m)) months.push(m);
  });
  const showMonthFilter = months.length >= 2;

  function getStatsText(list, selected) {
    const startVal = list[0].value;
    const endVal = list[list.length - 1].value;
    const pctChange =
      startVal !== null && startVal !== 0
        ? (((endVal - startVal) / startVal) * 100).toFixed(1)
        : "0.0";
    const sign = Number(pctChange) > 0 ? "+" : "";
    const count = list.length;
    const plural = count === 1 ? "" : "s";

    return {
      startVal,
      endVal,
      pctText: `${sign}${pctChange}%`,
      eyebrow:
        selected === "All"
          ? `LAST ${count} RECORDED UPDATE${plural.toUpperCase()}`
          : `${selected.toUpperCase()} — ${count} RECORDED UPDATE${plural.toUpperCase()}`,
      netLabel:
        selected === "All"
          ? `Net Change (${count} Update${plural})`
          : `Net Change (${selected} · ${count} Update${plural})`,
      note:
        selected === "All"
          ? `Last ${count} recorded ${variant} value update${plural} (gaps reflect days with no update). Referenced from public listings on ${source}.`
          : `${selected}: ${count} recorded ${variant} value update${plural} (gaps reflect days with no update). Referenced from public listings on ${source}.`,
    };
  }

  const initialStats = hasHistory ? getStatsText(history, "All") : null;

  petDetailContent.innerHTML = `
    <div class="detail-header">
      <div class="detail-title-group">
        ${pet.image ? `<img class="pet-logo-lg" src="${pet.image}" alt="${pet.name}" />` : ""}
        <div>
          <p class="eyebrow" id="detailEyebrow">${hasHistory ? initialStats.eyebrow : "NO RECORDED UPDATES"}</p>
          <h2>${pet.name}</h2>
          <p class="subtitle">${variant}</p>
        </div>
      </div>
      <span class="badge ${pet.severity}">${pet.status}</span>
    </div>

    ${
      hasHistory
        ? `
      <div class="stats-row">
        <div class="stat-box">
          <div class="stat-label">Oldest Listed</div>
          <div class="stat-value" id="statStartVal">${initialStats.startVal}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Latest Value</div>
          <div class="stat-value" id="statEndVal">${initialStats.endVal}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label" id="statNetLabel">${initialStats.netLabel}</div>
          <div class="stat-value" id="statPctVal" style="color: ${lineColor};">${initialStats.pctText}</div>
        </div>
      </div>

      <div class="chart-card">
        ${
          showMonthFilter
            ? `<div id="month-filter" class="month-filter">
                ${["All", ...months]
                  .map(
                    (label, i) =>
                      `<button class="month-btn${i === 0 ? " active" : ""}" data-month="${label}">${label}</button>`
                  )
                  .join("")}
              </div>`
            : ""
        }
        <div class="chart-wrap">
          <canvas id="petChart"></canvas>
        </div>
        <p class="chart-note" id="chartNote">${initialStats.note}</p>
      </div>
      `
        : `<div class="chart-card"><p class="muted">No history data added yet for this pet.</p></div>`
    }

    <div class="detail-info-card">
      <ul class="meta-list">
        <li><strong>Origin:</strong> ${pet.originCost}</li>
        <li><strong>Movement:</strong> ${pet.movement}</li>
        <li><strong>Liquidity:</strong> ${pet.liquidity}</li>
      </ul>
      <p class="reason">${pet.reason}</p>
    </div>
  `;

  if (!hasHistory) return;

  if (chartInstance) {
    chartInstance.destroy();
  }

  const ctx = document.getElementById("petChart").getContext("2d");
  chartInstance = new Chart(ctx, {
    type: "line",
    data: {
      labels: history.map((point) => point.date),
      datasets: [
        {
          label: `${pet.name} (${variant})`,
          data: history.map((point) => point.value),
          borderColor: lineColor,
          backgroundColor:
            pet.severity === "high"
              ? "rgba(239, 68, 68, 0.12)"
              : "rgba(245, 158, 11, 0.12)",
          borderWidth: 2.5,
          pointRadius: 5,
          pointHoverRadius: 7,
          pointBackgroundColor: lineColor,
          tension: 0.25,
          fill: true,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: "#141418",
          borderColor: "#26262e",
          borderWidth: 1,
          titleColor: "#f5f5f7",
          bodyColor: "#f5f5f7",
          padding: 10,
        },
      },
      scales: {
        x: {
          ticks: { color: "#9ca3af" },
          grid: { color: "rgba(255, 255, 255, 0.05)" },
        },
        y: {
          ticks: { color: "#9ca3af" },
          grid: { color: "rgba(255, 255, 255, 0.08)" },
        },
      },
    },
  });

  if (showMonthFilter) {
    const filterWrap = document.getElementById("month-filter");
    filterWrap.querySelectorAll(".month-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        filterWrap.querySelectorAll(".month-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");

        const selected = btn.dataset.month;
        const filtered =
          selected === "All"
            ? history
            : history.filter((entry) => getEntryMonth(entry) === selected);

        if (filtered.length === 0) return;

        chartInstance.data.labels = filtered.map((point) => point.date);
        chartInstance.data.datasets[0].data = filtered.map((point) => point.value);
        chartInstance.update();

        const updated = getStatsText(filtered, selected);
        document.getElementById("detailEyebrow").textContent = updated.eyebrow;
        document.getElementById("statStartVal").textContent = updated.startVal;
        document.getElementById("statEndVal").textContent = updated.endVal;
        document.getElementById("statNetLabel").textContent = updated.netLabel;
        document.getElementById("statPctVal").textContent = updated.pctText;
        document.getElementById("chartNote").textContent = updated.note;
      });
    });
  }
}

function renderCards() {
  const query = searchInput.value.trim().toLowerCase();

  const filtered = allPets.filter((pet) => {
    const matchesFilter = currentFilter === "all" || pet.severity === currentFilter;
    const matchesSearch =
      pet.name.toLowerCase().includes(query) ||
      pet.reason.toLowerCase().includes(query);
    return matchesFilter && matchesSearch;
  });

  if (filtered.length === 0) {
    cardsGrid.innerHTML = `<p class="muted">No flagged pets match your search.</p>`;
    return;
  }

  cardsGrid.innerHTML = filtered
    .map(
      (pet) => `
      <article class="card">
        <div class="card-top">
          <div class="pet-identity">
            ${pet.image ? `<img class="pet-logo" src="${pet.image}" alt="${pet.name}" />` : ""}
            <div>
              <button class="pet-name-link" data-open-pet="${pet.id}">${pet.name}</button>
              <div class="pet-variant">${pet.variant}</div>
            </div>
          </div>
          <span class="badge ${pet.severity}">${pet.status}</span>
        </div>
        <ul class="meta-list">
          <li><strong>Origin:</strong> ${pet.originCost}</li>
          <li><strong>Movement:</strong> ${pet.movement}</li>
          <li><strong>Liquidity:</strong> ${pet.liquidity}</li>
        </ul>
        <p class="reason">${pet.reason}</p>
      </article>
    `
    )
    .join("");

  document.querySelectorAll("[data-open-pet]").forEach((btn) => {
    btn.addEventListener("click", () => {
      showPage(`pet-${btn.dataset.openPet}`);
    });
  });
}

document.querySelectorAll("[data-page]").forEach((el) => {
  el.addEventListener("click", (e) => {
    e.preventDefault();
    showPage(el.dataset.page);
  });
});

window.addEventListener("hashchange", () => {
  const hash = window.location.hash.replace("#", "") || "home";
  showPage(hash, false);
});

fetch("data.json?t=" + Date.now())
  .then((res) => res.json())
  .then((data) => {
    allPets = data;
    renderCards();
    const initialHash = window.location.hash.replace("#", "") || "home";
    showPage(initialHash, false);
  })
  .catch(() => {
    cardsGrid.innerHTML = `<p class="muted">Could not load data.json. Make sure it is valid JSON.</p>`;
  });

searchInput.addEventListener("input", renderCards);

filterButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    filterButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    currentFilter = btn.dataset.filter;
    renderCards();
  });
});

// Interactive Guide Quiz — Chapter 01 (Alpaca)
const alpacaQuiz = document.getElementById("alpacaQuiz");
if (alpacaQuiz) {
  const buttons = alpacaQuiz.querySelectorAll(".quiz-option");
  const feedback = document.getElementById("quizFeedback");

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      buttons.forEach((b) => {
        b.disabled = true;
        if (b.dataset.answer === "correct") b.classList.add("correct");
      });

      if (btn.dataset.answer === "correct") {
        feedback.innerHTML =
          '<strong style="color:#22c55e;">Correct — Mostly fake value.</strong> A robotic +0.005 climb every single day with zero pullbacks on a lower-cost, non-preppy pet is a classic staircase pump.';
      } else {
        btn.classList.add("wrong");
        feedback.innerHTML =
          '<strong style="color:#ef4444;">Not quite — the correct answer is "Mostly fake value."</strong> Real demand moves unevenly. A robotic +0.005 climb every single day with zero pullbacks on a lower-cost, non-preppy pet is a classic staircase pump.';
      }
    });
  });
}

// Interactive Guide Quizzes — Chapter 03 (Liquidity)
function setupScopedQuiz(containerId, feedbackId, correctMsg, wrongMsg) {
  const container = document.getElementById(containerId);
  const feedback = document.getElementById(feedbackId);
  if (!container || !feedback) return;

  const buttons = container.querySelectorAll(".quiz-option");
  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      buttons.forEach((b) => {
        b.disabled = true;
        if (b.dataset.answer === "correct") b.classList.add("correct");
      });

      if (btn.dataset.answer === "correct") {
        feedback.innerHTML = correctMsg;
      } else {
        btn.classList.add("wrong");
        feedback.innerHTML = wrongMsg;
      }
    });
  });
}

setupScopedQuiz(
  "liquidityQuiz1",
  "liq1Feedback",
  '<strong style="color:#22c55e;">Correct — Fair.</strong> Even though the calculator shows -0.0075, Cow has much higher liquidity than Parrot because it is more affordable and consistently holds some of the highest demand in the game. Cows are easier to flip for overpays—and can even pull higher overpays overall. Using Border Collie as the add is also smart since it only has decent demand rather than crazy demand.',
  '<strong style="color:#ef4444;">Not quite — this trade is actually Fair.</strong> Raw numbers (-0.0075) don\'t tell the full story. Cow has higher liquidity than Parrot because it is more affordable with top-tier demand, making overpays easier and potentially higher. Using Border Collie as the add is a smart move since it only has decent demand instead of crazy demand.'
);

setupScopedQuiz(
  "liquidityQuiz2",
  "liq2Feedback",
  '<strong style="color:#22c55e;">Correct.</strong> OG pets like Parrot are stable, so their value increases slowly. Traders downgrade them into exotics when they want to gamble for faster value growth—taking on higher risk for potentially bigger gains.',
  '<strong style="color:#ef4444;">Not quite — the best answer is the 3rd option.</strong> Because Parrot is an OG pet, its value rises slowly. Downgrading into exotics is usually a gamble for greater value increase over time.'
);
