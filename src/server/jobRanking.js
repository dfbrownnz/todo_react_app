// Scores scraped jobs against job-profile.json. Pure functions, no I/O.

// Share of the score for each part. Parts the profile leaves blank are dropped
// and the rest are rescaled to 100.
const WEIGHTS = { role: 55, skills: 35, level: 10 };
// Total matched skill weight that earns full marks for skills.
const FULL_SKILL_WEIGHT = 8;
// Skills score when a job has no description, so it isn't treated as a mismatch.
const NO_DESCRIPTION_SKILLS = 0.4;
const LOCATION_FACTOR = { local: 1, remote: 1, unknown: 0.85, elsewhere: 0.4 };
const AVOID_FACTOR = 0.2;

const jobKey = job => `${job.company}|${job.id}`.toLowerCase();

const words = text => String(text || '').toLowerCase().match(/[a-z0-9+#.]+/g) || [];

// Every word of the phrase must appear in the title, in any order. Plural
// and -ing forms count, so "engineer" also finds "engineering".
function titleMatches(title, phrase) {
	const titleWords = words(title);
	const wanted = words(phrase);
	return (
		wanted.length > 0 &&
		wanted.every(w =>
			titleWords.some(t => [w, `${w}s`, `${w}ing`].includes(t))
		)
	);
}

function mentions(text, term) {
	const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	// One- and two-letter skills (Go, R, C) are case sensitive to avoid prose hits.
	const flags = term.length <= 2 ? '' : 'i';
	return new RegExp(`(^|[^A-Za-z0-9+#])${escaped}(?![A-Za-z0-9+#])`, flags).test(text);
}

const placesOf = job => [
	...new Set([job.location, ...(job.locations || [])].filter(Boolean)),
];

function locationFit(job, wanted = {}) {
	const places = placesOf(job);
	const local = (wanted.places || []).find(p => places.some(x => mentions(x, p)));
	if (local) return { kind: 'local', label: local };

	const remote = /\b(remote|virtual|work from home)\b/i.test(
		[job.remoteType, job.title, ...places].join(' ')
	);
	if (remote && wanted.remote) return { kind: 'remote', label: 'Remote' };

	const vague = places.every(p => /^(\d+|multiple) locations$/i.test(p.trim()));
	if (vague || /location\s*-?\s*op(en)?\b|open location/i.test(job.title)) {
		return { kind: 'unknown', label: 'Check location' };
	}
	return { kind: 'elsewhere', label: places[0] };
}

const activeSkills = profile =>
	(profile.skills || []).filter(s => s.name && s.weight > 0);

function scoreJob(job, profile) {
	const title = job.title || '';
	const hasDescription = Boolean(job.summary);
	const parts = {};

	const role = (profile.roles || [])
		.filter(r => (r.titles || []).some(t => titleMatches(title, t)))
		.sort((a, b) => b.weight - a.weight)[0];
	parts.role = role ? Math.min(1, role.weight) : 0;

	const skills = activeSkills(profile);
	const text = `${title}\n${job.summary || ''}`;
	const matched = skills.filter(s =>
		[s.name, ...(s.aliases || [])].some(term => mentions(text, term))
	);
	if (skills.length) {
		const total = matched.reduce((sum, s) => sum + s.weight, 0);
		const fit = Math.min(1, total / FULL_SKILL_WEIGHT);
		parts.skills = hasDescription ? fit : Math.max(fit, NO_DESCRIPTION_SKILLS);
	}

	const levels = profile.preferredLevels || [];
	if (levels.length) parts.level = levels.some(l => titleMatches(title, l)) ? 1 : 0;

	const available = Object.keys(parts).reduce((sum, k) => sum + WEIGHTS[k], 0);
	const earned = Object.keys(parts).reduce((sum, k) => sum + parts[k] * WEIGHTS[k], 0);

	const location = locationFit(job, profile.locations);
	const avoided = (profile.avoidTitles || []).find(t => titleMatches(title, t));
	const score =
		(earned / available) *
		100 *
		LOCATION_FACTOR[location.kind] *
		(avoided ? AVOID_FACTOR : 1);

	return {
		score: Math.round(score),
		role: role ? role.name : null,
		matchedSkills: matched.map(s => s.name),
		location,
		avoided: avoided || null,
		hasDescription,
	};
}

// The scraper can list one job several times; merge those and pool the locations.
function mergeDuplicates(jobs) {
	const byKey = new Map();
	jobs.forEach(job => {
		const key = jobKey(job);
		const existing = byKey.get(key);
		const locations = [...new Set([...placesOf(existing || {}), ...placesOf(job)])];
		byKey.set(key, { ...(existing || job), key, locations });
	});
	return [...byKey.values()];
}

function rankJobs(jobs, profile) {
	return mergeDuplicates(jobs)
		.map(job => ({
			key: job.key,
			id: job.id,
			company: job.company,
			title: job.title,
			url: job.url || job.applyUrl || '',
			posted: job.posted || '',
			locations: job.locations,
			summary: job.summary || '',
			fit: scoreJob(job, profile),
		}))
		.sort((a, b) => b.fit.score - a.fit.score || a.title.localeCompare(b.title));
}

module.exports = { rankJobs, scoreJob, titleMatches, mentions, jobKey, activeSkills };
