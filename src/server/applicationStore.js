// Saves one record per tracked job in a single JSON file.
const fs = require('fs');
const path = require('path');
const { jobKey } = require('./jobRanking');

const FILE_NAME = 'applications.json';
const STATUSES = [
	'Please Apply',
	'Applied',
	'Interviewing',
	'Offer',
	'Rejected',
	'Not Applicable',
];
// Statuses that mean an application was sent, so it has an applied date.
const SENT = ['Applied', 'Interviewing', 'Offer', 'Rejected'];

const badRequest = message => Object.assign(new Error(message), { status: 400 });

function localDate(date = new Date()) {
	const pad = n => String(n).padStart(2, '0');
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const isDate = value =>
	/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

// Before the tracker, each save wrote a JobPostStatus_<time>.json file.
function importOldStatuses(dir) {
	const records = {};
	if (!fs.existsSync(dir)) return records;
	fs.readdirSync(dir)
		.filter(n => /^JobPostStatus_.*\.json$/.test(n))
		.sort()
		.forEach(name => {
			const saved = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
			[].concat(saved.JobPostStatus || []).forEach(job => {
				if (!job.id || !job.company || !STATUSES.includes(job.status)) return;
				const key = jobKey(job);
				records[key] = {
					key,
					company: job.company,
					title: job.title,
					url: job.url || '',
					status: job.status,
					appliedOn: SENT.includes(job.status)
						? localDate(new Date(saved.savedAt))
						: null,
					notes: '',
					updatedAt: saved.savedAt,
				};
			});
		});
	return records;
}

function load(dir) {
	const file = path.join(dir, FILE_NAME);
	// A damaged file throws here, so it is never replaced with an empty one.
	if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
	return importOldStatuses(dir);
}

function save(dir, input) {
	const { key, company, title, url, status, appliedOn, notes } = input || {};
	if (!key || !company || !title) throw badRequest('key, company and title are required');
	if (status && !STATUSES.includes(status)) throw badRequest(`Unknown status: ${status}`);
	if (appliedOn && !isDate(appliedOn)) throw badRequest('appliedOn must be YYYY-MM-DD');

	const records = load(dir);
	if (!status && !notes) {
		delete records[key];
	} else {
		records[key] = {
			key,
			company,
			title,
			url: url || '',
			status: status || '',
			appliedOn: SENT.includes(status) ? appliedOn || localDate() : null,
			notes: notes || '',
			updatedAt: new Date().toISOString(),
		};
	}

	fs.mkdirSync(dir, { recursive: true });
	const file = path.join(dir, FILE_NAME);
	fs.writeFileSync(`${file}.tmp`, JSON.stringify(records, null, 2), 'utf8');
	fs.renameSync(`${file}.tmp`, file);
	return records;
}

module.exports = { load, save, localDate, STATUSES };
