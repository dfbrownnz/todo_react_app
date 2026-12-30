import { monthlyPlan } from './jobPlan';

const job = (key, score) => ({ key, company: 'ey', fit: { score } });
const jobs = [job('a', 90), job('b', 80), job('c', 70), job('d', 20)];
const picks = (applications, limit = 2) =>
	monthlyPlan(jobs, applications, { default: 5, ey: limit }, '2026-12')[0].picks.map(
		j => j.key
	);

test('suggests the best jobs up to the limit', () => {
	expect(picks({})).toEqual(['a', 'b']);
	expect(picks({}, 10)).toEqual(['a', 'b', 'c']);
});

test('puts jobs marked Please Apply first and skips handled ones', () => {
	expect(
		picks({
			c: { company: 'ey', status: 'Please Apply' },
			a: { company: 'ey', status: 'Not Applicable' },
		})
	).toEqual(['c', 'b']);
});

test('counts only applications sent this month', () => {
	const sent = appliedOn => ({ z: { company: 'EY', status: 'Rejected', appliedOn } });
	expect(picks(sent('2026-12-03'))).toEqual(['a']);
	expect(picks(sent('2026-11-30'))).toEqual(['a', 'b']);
});
