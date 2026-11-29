(() => {
  const study = document.getElementById('bench-study');
  if (!study) return;
  let zipLibrary;

  function loadZipLibrary() {
    if (window.fflate) return Promise.resolve(window.fflate);
    if (!zipLibrary) zipLibrary = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'assets/vendor/fflate-0.8.3.js';
      script.onload = () => resolve(window.fflate);
      script.onerror = () => { zipLibrary = null; script.remove(); reject(new Error('Word download unavailable')); };
      document.head.append(script);
    });
    return zipLibrary;
  }

  // Preserve the Word template styles and export the displayed Google Doc text
  // together with the final results, so there is only one manuscript to edit.
  async function downloadWord(link) {
    const originalLabel = link.textContent;
    if (link.getAttribute('aria-busy') === 'true') return;
    link.setAttribute('aria-busy', 'true');
    link.textContent = 'Preparing Word document…';
    try {
      await window.BenchStudyDocument.refresh(true);
      const [zip, response] = await Promise.all([loadZipLibrary(), fetch(link.href)]);
      if (!response.ok) throw new Error('Document template unavailable');
      const files = zip.unzipSync(new Uint8Array(await response.arrayBuffer()));
      const xml = new DOMParser().parseFromString(zip.strFromU8(files['word/document.xml']), 'application/xml');
      if (xml.getElementsByTagName('parsererror').length) throw new Error('Invalid document template');
      window.BenchStudyDocument.writeWordBody(xml);
      files['word/document.xml'] = zip.strToU8(new XMLSerializer().serializeToString(xml));
      const blob = new Blob([zip.zipSync(files)], {type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
      const url = URL.createObjectURL(blob), download = document.createElement('a');
      download.href = url; download.download = 'Bench Press Study.docx';
      document.body.append(download); download.click(); download.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      alert('Could not prepare the Word document. Please try again, or use Print / Save PDF in the study tab.');
    } finally {
      link.removeAttribute('aria-busy'); link.textContent = originalLabel;
    }
  }
  study.querySelector('[download]').addEventListener('click', event => {
    event.preventDefault(); downloadWord(event.currentTarget);
  });
})();
