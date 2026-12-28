// Loaded automatically by react-scripts' dev server (npm start).
// Exposes the scraped job JSON files to the browser.
const fs = require('fs');
const path = require('path');
const express = require('express'); // provided by react-scripts' dev server

const JOBS_DIR =
	process.env.JOBS_OUTPUT_DIR || 'D:\\dev\\code\\cs\\webscrapejobs\\output';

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

	app.post('/api/job-post-status', express.json({ limit: '20mb' }), async (req, res) => {
	try {
		const JobPostStatus = req.body;
		console.log(JobPostStatus)

		if (!JobPostStatus || typeof JobPostStatus !== 'object') {
			return res.status(400).json({ error: 'Invalid JobPostStatus payload' });
		}

		// Save inside ./output (or change to path.join(JOBS_DIR, 'output') if needed)
		const outputDir = path.join(JOBS_DIR, 'output');
		await fs.promises.mkdir(outputDir, { recursive: true });

		const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
		const fileName = `JobPostStatus_${timestamp}.json`;
		const filePath = path.join(outputDir, fileName);

		const recordToSave = {
			savedAt: new Date().toISOString(),
			JobPostStatus,
		};

		await fs.promises.writeFile(
			filePath,
			JSON.stringify(recordToSave, null, 2),
			'utf8'
		);

		res.status(201).json({
			message: 'JobPostStatus saved',
			fileName,
			filePath,
		});
	} catch (err) {
		res.status(500).json({ error: err.message });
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