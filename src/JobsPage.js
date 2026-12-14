import { useEffect, useMemo, useState } from 'react';
import {
	Anchor,
	Container,
	Group,
	MultiSelect,
	Pagination,
	ScrollArea,
	Select,
	Table,
	Text,
	Title,
} from '@mantine/core';

const PAGE_SIZE = 20;
const MAX_CELL_CHARS = 120;

function renderCell(value) {
	if (value === null || value === undefined || value === '') return '';
	if (Array.isArray(value)) value = value.join(', ');
	else if (typeof value === 'object') value = JSON.stringify(value);
	const text = String(value);

	if (/^https?:\/\//i.test(text)) {
		return (
			<Anchor href={text} target='_blank' rel='noreferrer' size='sm'>
				link
			</Anchor>
		);
	}
	if (text.length > MAX_CELL_CHARS) {
		return <span title={text}>{text.slice(0, MAX_CELL_CHARS)}…</span>;
	}
	return text;
}

export default function JobsPage() {
	const [files, setFiles] = useState([]);
	const [selectedFile, setSelectedFile] = useState(null);
	const [rows, setRows] = useState([]);
	const [companies, setCompanies] = useState([]);
	const [page, setPage] = useState(1);
	const [error, setError] = useState('');
	const [loading, setLoading] = useState(false);
	const [statuses, setStatuses] = useState({});

	const handleStatusChange = (jobId, newStatus) => {
		setStatuses(prev => ({
			...prev,
			[jobId]:   newStatus  , // Store both jobId and status
			
		}));
	};

	const [saving, setSaving] = useState(false);
	const [saveMessage, setSaveMessage] = useState('');

	const handleSubmit = async e => {
		e.preventDefault();

		// Merge selected statuses back into the job objects (only updated ones)
		const updatedJobs = rows
			.filter(job => statuses[job.id])
			.map(job => ({
				...job,
				status: statuses[job.id],
			}));

		if (!updatedJobs.length) {
			setSaveMessage('Nothing to save — no statuses selected.');
			return;
		}

		setSaving(true);
		setSaveMessage('');
		try {
			const res = await fetch('/api/job-post-status', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(updatedJobs),
			});
			const result = await res.json();
			if (!res.ok) throw new Error(result.error || `HTTP ${res.status}`);
			setSaveMessage(`Saved ${updatedJobs.length} job(s) to ${result.filePath}`);
		} catch (err) {
			setSaveMessage(`Save failed: ${err.message}`);
		} finally {
			setSaving(false);
		}
	};

	// // Load file list
	// useEffect(() => {
	// 	fetch('/api/job-post-status', {
	// 		method: 'POST',
	// 		headers: { 'Content-Type': 'application/json' },
	// 		body: JSON.stringify(JobPostStatus),
	// 	});
	// }, []);

	// Load file list
	useEffect(() => {
		fetch('/api/job-files')
			.then(r => (r.ok ? r.json() : r.json().then(e => Promise.reject(e))))
			.then(list => {
				setFiles(list);
				if (list.length) setSelectedFile(list[0].name);
			})
			.catch(e => setError(e.error || e.message || String(e)));
	}, []);

	// Load selected file
	useEffect(() => {
		if (!selectedFile) return;
		setLoading(true);
		setError('');
		fetch(`/api/job-files/${encodeURIComponent(selectedFile)}`)
			.then(r => (r.ok ? r.json() : r.json().then(e => Promise.reject(e))))
			.then(data => {
				setRows(Array.isArray(data) ? data : [data]);
				setCompanies([]);
				setPage(1);
			})
			.catch(e => {
				setRows([]);
				setError(e.error || e.message || String(e));
			})
			.finally(() => setLoading(false));
	}, [selectedFile]);

	// Columns = union of keys across all rows, in first-seen order
	const columns = useMemo(() => {
		const keys = new Set();
		rows.forEach(r => {
			if (r && typeof r === 'object') Object.keys(r).forEach(k => keys.add(k));
		});
		return [...keys];
	}, [rows]);

	const companyOptions = useMemo(() => {
		const counts = {};
		rows.forEach(r => {
			const c = r?.company || '(none)';
			counts[c] = (counts[c] || 0) + 1;
		});
		return Object.keys(counts)
			.sort((a, b) => a.localeCompare(b))
			.map(c => ({ value: c, label: `${c} (${counts[c]})` }));
	}, [rows]);

	const filtered = useMemo(() => {
		if (!companies.length) return rows;
		const set = new Set(companies);

		const filteredRows = myCityFilter(rows); // rows.filter(r => setCity.has(r?.locations || '(none)'));


		return filteredRows.filter(r => set.has(r?.company || '(none)'));
	}, [rows, companies]);

	function myCityFilter(rows) {
		const targetCities = ["Raleigh", "Durham, NC", "Raleigh, NC", "locations"];

		// Use an Array (not a Set) so .some() works
		const normalizedTargets = targetCities.map(city => city.trim().toLowerCase());
		const filteredJobs = rows;

		// const filteredJobs = rows.filter(job => {
		// 	if (!job.locations) return false;
		// 	//const cleanLocations = job.locations.toLowerCase();
		// 	const cleanLocations = toLowerText(job.locations);


		// 	return normalizedTargets.some(target =>  cleanLocations.includes(target));
		// });

		return filteredJobs;
	}

	function toLowerText(value) {
		if (!value) return "";
		if (Array.isArray(value)) return value.join(", ").toLowerCase();
		return String(value).toLowerCase();
	}


	const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
	const pageRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
	const STATUS_OPTIONS = ["", "Not Applicable", "Applied", "Please Apply"];

	return (
		<Container fluid px='lg' my={40}>
			<Title mb='md'>Scraped Jobs</Title>

			<Group align='flex-end' mb='md'>
				<Select
					label='File'
					data={files.map(f => f.name)}
					value={selectedFile}
					onChange={setSelectedFile}
					style={{ minWidth: 260 }}
				/>
				<MultiSelect
					label='Company'
					placeholder='All companies'
					data={companyOptions}
					value={companies}
					onChange={v => {
						setCompanies(v);
						setPage(1);
					}}
					searchable
					clearable
					style={{ minWidth: 320, flex: 1 }}
				/>
			</Group>

			{error && (
				<Text color='red' mb='md'>
					{error}
				</Text>
			)}

			<Text size='sm' color='dimmed' mb='xs'>
				{loading
					? 'Loading…'
					: `Showing ${filtered.length} of ${rows.length} rows`}
			</Text>

			{/* <ScrollArea>
				<Table striped highlightOnHover fontSize='xs'>
					<thead>
						<tr>
							{columns.map(c => (
								<th key={c}>{c}</th>
							))}
						</tr>
					</thead>
					<tbody>
						{pageRows.map((r, i) => (
							<tr key={`${r?.id ?? ""}-${i}`}>
								{columns.map(c => (
									<td key={c}>{renderCell(r?.[c])}</td>
								))}
							</tr>
						))}
					</tbody>
				</Table>
			</ScrollArea> */}

			{/* 2. Wrap your ScrollArea + Table in the form */}
			<form onSubmit={handleSubmit}>
				<div style={{ marginBottom: 8, display: "flex", gap: 12, alignItems: "center" }}>
					<button type="submit" disabled={saving}>
						{saving ? 'Saving…' : 'Save Statuses'}
					</button>
					{saveMessage && <span style={{ fontSize: 12 }}>{saveMessage}</span>}
					<span style={{ fontSize: 12 }}>
						{/* Selected: {Object.values(statuses).filter(Boolean).length} */}
							Selected: {Object.values(statuses)}
						</span>
				</div>

				<ScrollArea>
					<Table striped highlightOnHover fontSize='xs'>
						<thead>
							<tr>
								<th>Status</th>
								{columns.map(c => (
									<th key={c}>{c}</th>
								))}
							</tr>
						</thead>
						<tbody>
							{pageRows.map((r, i) => {
								const rowKey = r?.id ?? `row-${i}`;
								return (
									<tr key={`${r?.id ?? ""}-${i}`}>
										<td>
											<select
												aria-label={`Status for ${r?.title ?? rowKey}`}
												value={statuses[rowKey] ?? r?.status ?? ""}
												onChange={e => handleStatusChange(rowKey, e.target.value)}
											>
												<option value="">-- Select --</option>
												<option value="Not Applicable">Not Applicable</option>
												<option value="Applied">Applied</option>
												<option value="Please Apply">Please Apply</option>
											</select>
										</td>
										{columns.map(c => (
											<td key={c}>{renderCell(r?.[c])}</td>
										))}
									</tr>
								);
							})}
						</tbody>
					</Table>
				</ScrollArea>
			</form>
			{pageCount > 1 && (
				<Group position='center' mt='md'>
					<Pagination page={page} onChange={setPage} total={pageCount} />
				</Group>
			)}
		</Container>
	);
}
