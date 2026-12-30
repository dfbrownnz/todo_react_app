const { rankJobs, scoreJob, titleMatches, mentions } = require('./jobRanking');

const profile = {
	skills: [{ name: 'React', weight: 5 }, { name: 'Java', weight: 3 }],
	roles: [{ name: 'Software', weight: 1, titles: ['software engineer'] }],
	avoidTitles: ['intern'],
	locations: { places: ['Raleigh'], remote: true },
};
const job = extra => ({
	id: '1', company: 'ey', title: 'Software Engineer', location: 'Raleigh, NC',
	locations: [], summary: 'React and Java', ...extra,
});

test('matches titles by whole phrase', () => {
	expect(titleMatches('Manager, Software Engineering', 'software engineer')).toBe(true);
	expect(titleMatches('Databases Engineer', 'data engineer')).toBe(false);
	expect(titleMatches('Internal Audit', 'intern')).toBe(false);
});

test('matches skills as whole terms', () => {
	expect(mentions('JavaScript only', 'Java')).toBe(false);
	expect(mentions('C++ and C#', 'C++')).toBe(true);
	expect(mentions('we go fast', 'Go')).toBe(false);
});

test('scores a full match 100 and lowers it for location and avoided titles', () => {
	expect(scoreJob(job(), profile).score).toBe(100);
	expect(scoreJob(job({ location: 'Dallas, TX' }), profile).score).toBe(40);
	expect(scoreJob(job({ location: '4 Locations' }), profile).score).toBe(85);
	expect(scoreJob(job({ location: 'US', remoteType: 'Remote' }), profile).score).toBe(100);
	expect(scoreJob(job({ title: 'Software Engineer Intern' }), profile).score).toBe(20);
});

test('ignores skills until some are filled in', () => {
	expect(scoreJob(job({ summary: '' }), { ...profile, skills: [] }).score).toBe(100);
});

test('merges duplicates and pools their locations', () => {
	const ranked = rankJobs([job({ location: 'Dallas, TX' }), job()], profile);
	expect(ranked).toHaveLength(1);
	expect(ranked[0].locations).toEqual(['Dallas, TX', 'Raleigh, NC']);
	expect(ranked[0].fit.score).toBe(100);
});
