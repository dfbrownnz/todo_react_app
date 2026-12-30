// Loaded automatically by react-scripts' dev server (npm start).
// Exposes the scraped job JSON files to the browser.
const fs = require('fs');
const path = require('path');
const express = require('express'); // provided by react-scripts' dev server
const { rankJobs, activeSkills } = require('./server/jobRanking');
const applicationStore = require('./server/applicationStore');

const JOBS_DIR =
	process.env.JOBS_OUTPUT_DIR || 'D:\\dev\\code\\cs\\webscrapejobs\\output';

// Kept out of JOBS_DIR itself so the tracker isn't listed as a scrape.
const TRACKER_DIR = path.join(JOBS_DIR, 'output');
const PROFILE_FILE = path.join(__dirname, '..', 'job-profile.json');
const EXAMPLE_PROFILE_FILE = path.join(__dirname, '..', 'job-profile.example.json');

function readJson(file) {
	const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
	try {
		return JSON.parse(text);
	} catch (err) {
		throw new Error(`${path.basename(file)} is not valid JSON: ${err.message}`);
	}
}

module.exports = function (app) {
	// List the .json files in the output folder (newest first).
	app.get('/api/job-files', (req, res) => {
		fs.readdir(JOBS_DIR, (err, names) => {
			if (err) return res.status(500).json({ error: err.message });
			const files = names
				.filter(n => n.toLowerCase().endsWith('.json'))
				.map(n => ({
					name: n,
					mtime: fs.statSync(path.join(JOBS_DIR, n)).mtimeMs,
				}))
				.sort((a, b) => b.mtime - a.mtime);
			res.json(files);
		});
	});

	// Jobs from one file, scored against job-profile.json, best fit first.
	app.get('/api/ranked-jobs/:name', (req, res) => {
		const name = path.basename(req.params.name);
		if (!name.toLowerCase().endsWith('.json')) {
			return res.status(400).json({ error: 'Only .json files are allowed' });
		}
		try {
			const profile = readJson(
				fs.existsSync(PROFILE_FILE) ? PROFILE_FILE : EXAMPLE_PROFILE_FILE
			);
			const jobs = readJson(path.join(JOBS_DIR, name));
			res.json({
				jobs: rankJobs(excludeByTitle([].concat(jobs)), profile),
				limits: profile.monthlyLimits || {},
				hasSkills: activeSkills(profile).length > 0,
			});
		} catch (err) {
			res.status(err.code === 'ENOENT' ? 404 : 500).json({ error: err.message });
		}
	});

	app.get('/api/applications', (req, res) => {
		try {
			res.json(applicationStore.load(TRACKER_DIR));
		} catch (err) {
			res.status(500).json({ error: err.message });
		}
	});

	app.post('/api/applications', express.json(), (req, res) => {
		try {
			res.json(applicationStore.save(TRACKER_DIR, req.body));
		} catch (err) {
			res.status(err.status || 500).json({ error: err.message });
		}
	});

	// Return the contents of one file. basename() prevents path traversal.
	// app.get('/api/job-files/:name', (req, res) => {
	// 	const name = path.basename(req.params.name);
	// 	if (!name.toLowerCase().endsWith('.json')) {
	// 		return res.status(400).json({ error: 'Only .json files are allowed' });
	// 	}
	// 	res.sendFile(path.join(JOBS_DIR, name), err => {
	// 		if (err && !res.headersSent) {
	// 			res.status(404).json({ error: `File not found: ${name}` });
	// 		}
	// 	});
	// });
	// Return the contents of one file with transformed fields. basename() prevents path traversal.
app.get('/api/job-files/:name', async (req, res) => {
	const name = path.basename(req.params.name);
	if (!name.toLowerCase().endsWith('.json')) {
		return res.status(400).json({ error: 'Only .json files are allowed' });
	}

	const filePath = path.join(JOBS_DIR, name);

	try {
		const raw = await fs.promises.readFile(filePath, 'utf8');
		const data = JSON.parse(raw);

		const transformJob = (item) => {
			if (!item || typeof item !== 'object') return item;

			const { location, locations, source, sourceUrl, ...rest } = item;
			// sourceUrl

			// Merge location and locations into a single array of unique non-empty values
			const mergedLocations = [
				...(Array.isArray(location) ? location : location ? [location] : []),
				...(Array.isArray(locations) ? locations : locations ? [locations] : [])
			].filter((val, idx, arr) => val && arr.indexOf(val) === idx);

			return {
				...rest,
				...(mergedLocations.length > 0 ? { locations: mergedLocations } : {})
			};
		};

		// Handle both an array of jobs or a single job object
		const result = Array.isArray(data)
			? data.map(transformJob)
			: transformJob(data);

			const filteredResult = excludeByTitle(Array.isArray(result) ? result : [result]);
		// res.json(result);
		res.json(filteredResult);
	} catch (err) {
		if (err.code === 'ENOENT') {
			return res.status(404).json({ error: `File not found: ${name}` });
		}
		res.status(500).json({ error: `Failed to process file: ${name}` });
	}
});
};


const EXCLUDED_TERMS = [
  'sap',
  'workday',
  'hcm',
  'epic',
  'nextgen',
  'scm oracle cloud',
  'entra', 
  'servicenow', 
  'oracle cloud finance', 
  'tmt assurance ', 
  'netsuite', 
  'relex', 
  'oracle epm', 
  'oracle cx', 
  'awm', 
  'csx'
];

function excludeByTitle(items, terms = EXCLUDED_TERMS) {
  return items.filter(item => {
    const title = item.title?.toLowerCase() ?? '';
    return !terms.some(term => title.includes(term.toLowerCase()));
  });
}