// Settings.html
// Cancel button changes a pending request to Cancelled and returns its quantity to stock.

async function initPage() {
    const session = await requireAuth();
    if (!session) return; // Stops the rest of the page from running while redirecting

    const cancelButtons = document.querySelectorAll(".cancel-btn");
    const stockSummary = document.querySelector(".stock-summary");
    const stockSummaryText = document.getElementById("stock-summary-text");

    // Updates the stock summary after a request is cancelled
    function updateStockSummary(item, quantity) {
        if (item !== stockSummary.dataset.item) {
            return;
        }

        const available = Number(stockSummary.dataset.available) + quantity;
        stockSummary.dataset.available = available;
        stockSummaryText.textContent = available + " available after cancelling your " + quantity + "-table request";
    }

    // Click event for every Cancel button
    cancelButtons.forEach(function (button) {
        button.addEventListener("click", function () {
            const row = button.closest("tr");
            const status = row.querySelector(".status");

            status.textContent = "Cancelled";
            status.className = "status status-cancelled";

            button.parentElement.innerHTML = '<span class="no-action">No active request</span>';

            updateStockSummary(row.dataset.item, Number(row.dataset.quantity));

            // Sends the cancellation to the backend / API
        });
    });
}

initPage();