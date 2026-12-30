// Works out how many applications are left this month and which jobs to use them on.
export const MIN_PICK_SCORE = 50;

export function currentMonth(date = new Date()) {
	return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function limitFor(company, limits = {}) {
	return limits[company.toLowerCase()] ?? limits.default ?? Infinity;
}

export function sentThisMonth(company, applications, month) {
	return Object.values(applications).filter(
		a =>
			a.company.toLowerCase() === company.toLowerCase() &&
			(a.appliedOn || '').startsWith(month)
	).length;
}

// One entry per company. Picks are jobs marked "Please Apply", then the best
// untouched jobs, up to the number of applications left.
export function monthlyPlan(jobs, applications, limits, month) {
	return [...new Set(jobs.map(j => j.company))]
		.map(company => {
			const limit = limitFor(company, limits);
			const sent = sentThisMonth(company, applications, month);
			const statusOf = j => applications[j.key]?.status;
			const own = jobs.filter(j => j.company === company);
			const chosen = own.filter(j => statusOf(j) === 'Please Apply');
			const suggested = own.filter(
				j => !statusOf(j) && j.fit.score >= MIN_PICK_SCORE
			);
			return {
				company,
				limit,
				sent,
				picks: [...chosen, ...suggested].slice(0, Math.max(0, limit - sent)),
			};
		})
		.filter(p => p.picks.length || p.sent)
		.sort((a, b) => (b.picks[0]?.fit.score ?? 0) - (a.picks[0]?.fit.score ?? 0));
}
