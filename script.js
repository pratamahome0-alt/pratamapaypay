const storageKey = 'pertama-web-expenses';
const backupFormat = 'pertama-web-expenses-backup';
const categories = ['Makanan', 'Transportasi', 'Belanja', 'Tagihan', 'Hiburan', 'Lainnya'];
const parseAmount = (value) => Number(String(value).replace(/[^0-9]/g, '')) || 0;

function loadExpenses() {
	try {
		const savedExpenses = JSON.parse(localStorage.getItem(storageKey) || '[]');
		return Array.isArray(savedExpenses) ? savedExpenses.map((item) => ({
			...item,
			amount: parseAmount(item.amount)
		})) : [];
	} catch (error) {
		return [];
	}
}

let expenses = loadExpenses();
const today = new Date();
const dateKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const currentDate = dateKey(today);
const formatMoney = (value) => `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Math.round(value))}`;
const toAmount = (value) => parseAmount(value);
const formatDate = (value, long = false) => new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: long ? 'long' : 'short', year: long ? 'numeric' : undefined }).format(new Date(value + 'T00:00:00'));
const icons = { Makanan: '🍽', Transportasi: '↗', Belanja: '◈', Tagihan: '▤', Hiburan: '♪', Lainnya: '•' };

document.getElementById('todayLabel').textContent = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(today);
document.getElementById('formDate').textContent = formatDate(currentDate, true);
document.getElementById('expenseDate').value = currentDate;
document.getElementById('filterDate').value = '';
document.getElementById('summaryMonth').value = currentDate.slice(0, 7);

function save() {
	localStorage.setItem(storageKey, JSON.stringify(expenses));
}

function isValidExpense(item) {
	return item && typeof item === 'object'
		&& Number.isSafeInteger(item.id)
		&& typeof item.description === 'string'
		&& item.description.trim().length > 0
		&& item.description.length <= 50
		&& Number.isFinite(item.amount)
		&& item.amount > 0
		&& categories.includes(item.category)
		&& typeof item.date === 'string'
		&& /^\d{4}-\d{2}-\d{2}$/.test(item.date)
		&& !Number.isNaN(new Date(`${item.date}T00:00:00`).getTime())
		&& new Date(`${item.date}T00:00:00`).toISOString().slice(0, 10) === item.date
		&& typeof item.time === 'string'
		&& /^\d{1,2}[:.]\d{2}$/.test(item.time)
		&& Number.isFinite(item.createdAt);
}

function exportExpenses() {
	const backup = {
		format: backupFormat,
		version: 1,
		exportedAt: new Date().toISOString(),
		expenses
	};
	const file = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
	const url = URL.createObjectURL(file);
	const link = document.createElement('a');
	link.href = url;
	link.download = `cadangan-pengeluaran-${currentDate}.json`;
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
	showToast('Cadangan berhasil diunduh');
}

async function importExpenses(file) {
	const backup = JSON.parse(await file.text());
	const expenseIds = new Set(backup && Array.isArray(backup.expenses) ? backup.expenses.map((item) => item && item.id) : []);
	if (!backup || backup.format !== backupFormat || backup.version !== 1
		|| !Array.isArray(backup.expenses) || !backup.expenses.every(isValidExpense)
		|| expenseIds.size !== backup.expenses.length) {
		throw new Error('Format cadangan tidak valid');
	}
	if (!window.confirm('Impor akan mengganti semua catatan saat ini. Lanjutkan?')) return;
	localStorage.setItem(storageKey, JSON.stringify(backup.expenses));
	expenses = backup.expenses;
	document.getElementById('filterDate').value = '';
	render();
	showToast('Cadangan berhasil dipulihkan');
}

function showToast(message) {
	const toast = document.getElementById('toast');
	toast.textContent = message;
	toast.classList.add('show');
	setTimeout(() => toast.classList.remove('show'), 2200);
}

function renderMonthlySummary() {
	const selectedMonth = document.getElementById('summaryMonth').value;
	const monthlyExpenses = expenses.filter((item) => item.date.startsWith(selectedMonth));
	const total = monthlyExpenses.reduce((sum, item) => sum + toAmount(item.amount), 0);
	const highest = monthlyExpenses.reduce((max, item) => Math.max(max, toAmount(item.amount)), 0);
	document.getElementById('monthlyTotal').textContent = formatMoney(total);
	document.getElementById('monthlyCount').textContent = monthlyExpenses.length;
	document.getElementById('monthlyHighest').textContent = formatMoney(highest);
	document.getElementById('monthlySubtitle').textContent = `Ringkasan ${new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(new Date(`${selectedMonth}-01T00:00:00`))}.`;
	drawMonthlyChart(selectedMonth, monthlyExpenses);
}

function drawMonthlyChart(selectedMonth, monthlyExpenses) {
	const canvas = document.getElementById('monthlyChart');
	const description = document.getElementById('monthlyChartDescription');
	const monthDate = new Date(`${selectedMonth}-01T00:00:00`);
	const dayCount = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0).getDate();
	const dailyTotals = Array(dayCount).fill(0);
	monthlyExpenses.forEach((item) => {
		const day = Number(item.date.slice(-2));
		if (day >= 1 && day <= dayCount) dailyTotals[day - 1] += toAmount(item.amount);
	});

	const bestAmount = Math.max(...dailyTotals);
	const bestDay = dailyTotals.indexOf(bestAmount) + 1;
	const chartLabel = bestAmount
		? `Hari dengan pengeluaran tertinggi: ${bestDay} ${new Intl.DateTimeFormat('id-ID', { month: 'long' }).format(monthDate)}, ${formatMoney(bestAmount)}.`
		: 'Belum ada pengeluaran pada bulan ini.';
	description.textContent = chartLabel;
	canvas.setAttribute('aria-label', `Grafik batang total pengeluaran untuk setiap tanggal. ${chartLabel}`);

	const bounds = canvas.getBoundingClientRect();
	const ratio = window.devicePixelRatio || 1;
	const width = bounds.width;
	const height = bounds.height;
	canvas.width = Math.round(width * ratio);
	canvas.height = Math.round(height * ratio);
	const context = canvas.getContext('2d');
	context.setTransform(ratio, 0, 0, ratio, 0, 0);
	context.clearRect(0, 0, width, height);

	const margin = { top: 12, right: 12, bottom: 30, left: 62 };
	const plotWidth = width - margin.left - margin.right;
	const plotHeight = height - margin.top - margin.bottom;
	const targetStep = Math.max(1, bestAmount) / 6;
	const stepMagnitude = 10 ** Math.floor(Math.log10(targetStep));
	const normalizedStep = targetStep / stepMagnitude;
	const stepFactor = normalizedStep < 1.5 ? 1 : normalizedStep < 3.5 ? 2 : normalizedStep < 7.5 ? 5 : 10;
	const tickStep = stepFactor * stepMagnitude;
	const maxValue = (Math.ceil(bestAmount / tickStep) + 1) * tickStep;
	const formatAxisAmount = (value) => `Rp ${new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 }).format(value)}`;

	context.fillStyle = 'rgba(221, 241, 232, 0.42)';
	context.fillRect(margin.left, margin.top, plotWidth, plotHeight);
	context.font = '11px Arial, sans-serif';
	context.textAlign = 'right';
	context.textBaseline = 'middle';
	const tickCount = Math.round(maxValue / tickStep);
	for (let tick = 0; tick <= tickCount; tick += 1) {
		const y = margin.top + (plotHeight * tick) / tickCount;
		const value = maxValue - tick * tickStep;
		context.strokeStyle = tick === tickCount ? 'rgba(23, 107, 104, 0.3)' : 'rgba(59, 89, 89, 0.12)';
		context.lineWidth = tick === tickCount ? 1.4 : 1;
		context.beginPath();
		context.moveTo(margin.left, y);
		context.lineTo(width - margin.right, y);
		context.stroke();
		context.fillStyle = '#718582';
		context.fillText(formatAxisAmount(value), margin.left - 8, y);
	}

	const slotWidth = plotWidth / dayCount;
	const barWidth = Math.max(3, Math.min(20, slotWidth * 0.62));
	dailyTotals.forEach((amount, index) => {
		if (!amount) return;
		const barHeight = Math.max(4, (amount / maxValue) * plotHeight);
		const x = margin.left + slotWidth * index + (slotWidth - barWidth) / 2;
		const y = margin.top + plotHeight - barHeight;
		const isPeak = amount === bestAmount;
		const radius = Math.min(6, barWidth / 2, barHeight / 2);
		const gradient = context.createLinearGradient(0, y, 0, y + barHeight);
		gradient.addColorStop(0, isPeak ? '#e4a96c' : '#2b8a7e');
		gradient.addColorStop(1, isPeak ? '#f0c99e' : '#9dd2b8');
		context.fillStyle = gradient;
		context.beginPath();
		context.moveTo(x, y + radius);
		context.arcTo(x, y, x + radius, y, radius);
		context.lineTo(x + barWidth - radius, y);
		context.arcTo(x + barWidth, y, x + barWidth, y + radius, radius);
		context.lineTo(x + barWidth, y + barHeight);
		context.lineTo(x, y + barHeight);
		context.closePath();
		context.fill();
	});

	context.fillStyle = '#647b78';
	context.textAlign = 'center';
	context.textBaseline = 'top';
	for (let day = 1; day <= dayCount; day += 1) {
		if (day === 1 || day % 5 === 0 || day === dayCount) {
			const x = margin.left + slotWidth * (day - 0.5);
			context.fillText(String(day), x, height - margin.bottom + 9);
		}
	}
}

function render() {
	const selectedDate = document.getElementById('filterDate').value;
	const filteredExpenses = selectedDate ? expenses.filter((item) => item.date === selectedDate) : expenses;
	const visible = filteredExpenses.sort((a, b) => b.createdAt - a.createdAt);
	const summaryExpenses = selectedDate ? visible : expenses.filter((item) => item.date === currentDate);
	const total = summaryExpenses.reduce((sum, item) => sum + toAmount(item.amount), 0);
	const highest = summaryExpenses.reduce((max, item) => Math.max(max, toAmount(item.amount)), 0);
	document.getElementById('totalToday').textContent = formatMoney(total);
	document.getElementById('countToday').textContent = summaryExpenses.length;
	document.getElementById('highestToday').textContent = formatMoney(highest);
	document.getElementById('listSubtitle').textContent = selectedDate ? (selectedDate === currentDate ? 'Transaksi hari ini.' : `Transaksi pada ${formatDate(selectedDate, true)}.`) : 'Transaksi dipisahkan berdasarkan tanggal.';
	const grouped = summaryExpenses.reduce((result, item) => {
		result[item.category] = (result[item.category] || 0) + toAmount(item.amount);
		return result;
	}, {});
	const categoryColors = ['green', 'yellow', 'blue', ''];
	document.getElementById('categorySummary').innerHTML = Object.entries(grouped).map(([name, value], index) => `<div class="category-row"><span class="category-name"><i class="dot ${categoryColors[index % categoryColors.length]}"></i>${name}</span><span class="category-total">${formatMoney(value)}</span></div>`).join('') || '<div class="category-row"><span class="category-name"><i class="dot green"></i>Belum ada kategori</span><span class="category-total">-</span></div>';
	const groupedByDate = Object.groupBy ? Object.groupBy(visible, (item) => item.date) : visible.reduce((result, item) => { (result[item.date] ||= []).push(item); return result; }, {});
	document.getElementById('expenseList').innerHTML = visible.length ? Object.entries(groupedByDate).map(([date, items]) => `<section class="date-group"><h3 class="date-group-title">${formatDate(date, true)}</h3>${items.map((item) => `<article class="expense-item"><div class="expense-icon">${icons[item.category] || '•'}</div><div><p class="expense-title">${escapeHtml(item.description)}</p><p class="expense-meta">${item.category} · ${item.time}</p></div><strong class="expense-amount">${formatMoney(item.amount)}</strong><button type="button" class="delete-button" data-id="${item.id}" aria-label="Hapus ${escapeHtml(item.description)}" title="Hapus catatan">Hapus</button></article>`).join('')}</section>`).join('') : '<div class="empty-state">Belum ada catatan untuk tanggal ini.<br>Mulai dari satu pengeluaran kecil.</div>';
	renderMonthlySummary();
}

function escapeHtml(value) {
	return value.replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[character]));
}

document.getElementById('expenseForm').addEventListener('submit', (event) => {
	event.preventDefault();
	const description = document.getElementById('description').value.trim();
	const amount = parseAmount(document.getElementById('amount').value);
	const category = document.getElementById('category').value;
	const expenseDate = document.getElementById('expenseDate').value;
	if (!description || !amount || amount < 1 || !expenseDate) return;
	expenses.push({ id: Date.now(), description, amount, category, date: expenseDate, time: new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(new Date()), createdAt: Date.now() });
	save();
	event.target.reset();
	document.getElementById('expenseDate').value = currentDate;
	document.getElementById('formDate').textContent = formatDate(currentDate, true);
	document.getElementById('filterDate').value = '';
	render();
	showToast('Catatan berhasil disimpan');
});

document.getElementById('filterDate').addEventListener('change', render);
document.getElementById('expenseDate').addEventListener('change', (event) => {
	if (event.target.value) document.getElementById('formDate').textContent = formatDate(event.target.value, true);
});
document.getElementById('summaryMonth').addEventListener('change', renderMonthlySummary);
document.getElementById('showAllDates').addEventListener('click', () => {
	document.getElementById('filterDate').value = '';
	render();
});
document.getElementById('exportExpenses').addEventListener('click', exportExpenses);
document.getElementById('importExpenses').addEventListener('click', () => {
	document.getElementById('backupFile').click();
});
document.getElementById('backupFile').addEventListener('change', async (event) => {
	const file = event.target.files[0];
	if (!file) return;
	try {
		await importExpenses(file);
	} catch (error) {
		showToast(error instanceof SyntaxError ? 'File JSON tidak dapat dibaca' : error.message);
	} finally {
		event.target.value = '';
	}
});
document.getElementById('expenseList').addEventListener('click', (event) => {
	const button = event.target.closest('.delete-button');
	if (!button) return;
	expenses = expenses.filter((item) => item.id !== Number(button.dataset.id));
	save();
	render();
	showToast('Catatan dihapus');
});

render();
