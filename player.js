// Optional full weights, selected locally. No remote model requests.
if (typeof window !== 'undefined') {
  window.TagRep = TagRep;
  window.addEventListener('keydown', event => {
    if (event.code !== 'KeyM' || !event.altKey || !event.shiftKey || event.repeat) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const picker = document.createElement('input');
    picker.type = 'file';
    picker.accept = '.tr4';
    picker.onchange = async () => {
      const file = picker.files[0];
      if (!file) return;
      try {
        if (file.size !== 100663296) throw new Error('Choose tag-rep.tr4');
        const data = await file.arrayBuffer();
        const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',data));
        if (Array.from(digest,n=>n.toString(16).padStart(2,'0')).join('') !== '0ca6597ef25111fd907495b5d41eedeaf33be22deaa4465fdc6953849fec313c')
          throw new Error('Tag-rep checksum mismatch');
        TagRep.load(data);
        window.alert('Tag-rep-0.2B is ready for new imports in this tab.');
      } catch (error) { window.alert(error.message); }
    };
    picker.click();
  }, true);
}
