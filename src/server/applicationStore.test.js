const fs = require('fs');
const os = require('os');
const path = require('path');
const { load, save, localDate } = require('./applicationStore');

let dir;
beforeEach(() => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tracker-'));
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

const job = { key: 'ey|1', company: 'ey', title: 'Engineer' };

test('dates an application and keeps the date as it progresses', () => {
	expect(save(dir, { ...job, status: 'Applied' })['ey|1'].appliedOn).toBe(localDate());
	save(dir, { ...job, status: 'Interviewing', appliedOn: '2026-12-01' });
	expect(load(dir)['ey|1']).toMatchObject({
		status: 'Interviewing',
		appliedOn: '2026-12-01',
	});
});

test('clearing the status removes the record', () => {
	save(dir, { ...job, status: 'Applied' });
	expect(save(dir, { ...job, status: '' })).toEqual({});
});

test('imports statuses saved before the tracker, newest last', () => {
	const old = (stamp, status) =>
		fs.writeFileSync(
			path.join(dir, `JobPostStatus_${stamp}.json`),
			JSON.stringify({
				savedAt: `${stamp}T17:00:00Z`,
				JobPostStatus: [{ id: '1', company: 'EY', title: 'Engineer', status }],
			})
		);
	old('2026-12-08', 'Please Apply');
	old('2026-12-09', 'Not Applicable');
	expect(load(dir)['ey|1'].status).toBe('Not Applicable');
});

test('rejects bad input and never overwrites a damaged file', () => {
	expect(() => save(dir, { ...job, status: 'Maybe' })).toThrow('Unknown status');
	const file = path.join(dir, 'applications.json');
	fs.writeFileSync(file, '{broken');
	expect(() => save(dir, { ...job, status: 'Applied' })).toThrow();
	expect(fs.readFileSync(file, 'utf8')).toBe('{broken');
});
