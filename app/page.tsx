"use client";

import { useState } from "react";
import * as XLSX from "xlsx";
import type { Conducteur } from "@/lib/types";

type Channel = "tf1" | "fr2";

function formatDate(iso: string): string {
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
}

function downloadExcel(conducteur: Conducteur, channel: Channel) {
  const maxRows = Math.max(
    ...conducteur.dates.map((d) => conducteur.subjectsByDate[d].length)
  );

  // Header row: formatted dates
  const header = conducteur.dates.map(formatDate);

  // Data rows: one row per position
  const rows = Array.from({ length: maxRows }, (_, i) =>
    conducteur.dates.map((date) => {
      const subject = conducteur.subjectsByDate[date][i];
      return subject ? subject.titre : "";
    })
  );

  const ws = XLSX.utils.aoa_to_sheet([header, ...rows]);

  // Column width: auto-fit to ~40 chars
  ws["!cols"] = conducteur.dates.map(() => ({ wch: 40 }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, channel === "tf1" ? "TF1" : "France 2");

  const filename = `conducteur_${channel}_${new Date().toISOString().slice(0, 10)}.xlsx`;
  XLSX.writeFile(wb, filename);
}

export default function Home() {
  const [channel, setChannel] = useState<Channel>("tf1");
  const [pages, setPages] = useState(3);
  const [conducteur, setConducteur] = useState<Conducteur | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setConducteur(null);

    try {
      const res = await fetch(`/api/scrape?channel=${channel}&pages=${pages}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Erreur inconnue");
      setConducteur(data as Conducteur);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  const maxRows = conducteur
    ? Math.max(...conducteur.dates.map((d) => conducteur.subjectsByDate[d].length))
    : 0;

  const totalSubjects = conducteur
    ? Object.values(conducteur.subjectsByDate).reduce((a, b) => a + b.length, 0)
    : 0;

  return (
    <main className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 px-6 py-4">
        <h1 className="text-2xl font-bold text-gray-900">Conducteur JT 20h</h1>
        <p className="text-sm text-gray-500 mt-1">
          Visualisez les sujets traités par le JT 20h de TF1 et France 2
        </p>
      </header>

      <div className="px-6 py-6">
        {/* Form */}
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-xl border border-gray-200 p-6 flex flex-wrap items-end gap-6 shadow-sm"
        >
          {/* Channel */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Chaîne</label>
            <div className="flex rounded-lg overflow-hidden border border-gray-200">
              {(["tf1", "fr2"] as Channel[]).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setChannel(ch)}
                  className={`px-5 py-2 text-sm font-semibold transition-colors ${
                    channel === ch
                      ? ch === "tf1"
                        ? "bg-blue-600 text-white"
                        : "bg-red-600 text-white"
                      : "bg-white text-gray-600 hover:bg-gray-50"
                  }`}
                >
                  {ch === "tf1" ? "TF1" : "France 2"}
                </button>
              ))}
            </div>
          </div>

          {/* Pages */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Nombre de pages{" "}
              <span className="text-gray-400 font-normal">
                (~{channel === "tf1" ? pages * 100 : pages * 15} sujets)
              </span>
            </label>
            <input
              type="number"
              min={1}
              max={10}
              value={pages}
              onChange={(e) => setPages(parseInt(e.target.value, 10))}
              className="w-24 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={loading}
            className={`px-6 py-2 rounded-lg text-sm font-semibold text-white transition-colors ${
              loading
                ? "bg-gray-400 cursor-not-allowed"
                : channel === "tf1"
                ? "bg-blue-600 hover:bg-blue-700"
                : "bg-red-600 hover:bg-red-700"
            }`}
          >
            {loading ? "Chargement…" : "Générer le conducteur"}
          </button>
        </form>

        {/* Error */}
        {error && (
          <div className="mt-4 bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm">
            {error}
          </div>
        )}

        {/* Loading */}
        {loading && (
          <div className="mt-8 text-center text-gray-500 text-sm">
            <div className="inline-block w-6 h-6 border-2 border-gray-300 border-t-blue-600 rounded-full animate-spin mb-2" />
            <p>Scraping en cours, cela peut prendre quelques secondes…</p>
          </div>
        )}

        {/* Results */}
        {conducteur && conducteur.dates.length > 0 && (
          <div className="mt-6">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm text-gray-500">
                {conducteur.dates.length} jours • {totalSubjects} sujets
              </p>
              <button
                onClick={() => downloadExcel(conducteur, channel)}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white bg-green-600 hover:bg-green-700 transition-colors"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clipRule="evenodd" />
                </svg>
                Télécharger Excel
              </button>
            </div>

            <div className="overflow-x-auto rounded-xl border border-gray-200 shadow-sm">
              <table className="text-sm border-collapse w-max">
                <thead>
                  <tr>
                    {conducteur.dates.map((date) => (
                      <th
                        key={date}
                        className={`px-4 py-3 text-xs font-bold text-white text-center sticky top-0 whitespace-nowrap ${
                          channel === "tf1" ? "bg-blue-600" : "bg-red-600"
                        }`}
                      >
                        {formatDate(date)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: maxRows }, (_, rowIdx) => (
                    <tr key={rowIdx} className={rowIdx % 2 === 0 ? "bg-white" : "bg-gray-50"}>
                      {conducteur.dates.map((date) => {
                        const subject = conducteur.subjectsByDate[date][rowIdx];
                        return (
                          <td
                            key={date}
                            className="px-4 py-2 align-top border-b border-gray-100 max-w-xs"
                          >
                            {subject ? (
                              <a
                                href={subject.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-gray-800 hover:text-blue-600 hover:underline leading-snug block"
                              >
                                {subject.titre}
                                {subject.duree && (
                                  <span className="ml-1 text-xs text-gray-400">
                                    {subject.duree}
                                  </span>
                                )}
                              </a>
                            ) : null}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {conducteur && conducteur.dates.length === 0 && (
          <div className="mt-4 text-gray-500 text-sm">Aucun sujet trouvé.</div>
        )}
      </div>
    </main>
  );
}
