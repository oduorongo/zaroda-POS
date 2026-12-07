import { assistedEmail, importsUrl } from './assisted-import.util';

describe('assisted import', () => {
  const env = {
    CONSTRUCTION_DOMAIN: 'https://build.example.app/',
    SHAMBA_DOMAIN: 'shamba.example.app',
    BACKOFFICE_BASE_URL: 'https://app.example.com/',
  };

  it("links to the page on the business's own app address, from the env", () => {
    expect(importsUrl('CONSTRUCTION', env)).toBe(
      'https://build.example.app/import',
    );
    expect(importsUrl('FARM', env)).toBe('https://shamba.example.app/import');
    expect(importsUrl('RENTAL', env)).toBe('https://app.example.com/import');
    expect(importsUrl('RETAIL', env)).toBe('https://app.example.com/import');
    expect(importsUrl('RETAIL', {})).toBeNull();
  });

  it('tells the owner what was brought in and how to undo it', () => {
    const m = assistedEmail({
      business: 'Uriri Duka',
      staff: 'Jane Achieng',
      kind: 'Suppliers',
      fileName: 'suppliers.xlsx',
      counts: { suppliers: 12, skipped: 0 },
      url: 'https://app.example.com/import',
    });
    expect(m.subject).toBe('ZARODA brought in your suppliers for Uriri Duka');
    expect(m.text).toContain(
      'Jane Achieng from ZARODA brought in your suppliers from suppliers.xlsx: 12 suppliers.',
    );
    expect(m.text).toContain('undo the whole import within 14 days');
    expect(m.html).toContain('https://app.example.com/import');
  });

  it('says when an import was undone, and why, escaping what it shows', () => {
    const m = assistedEmail({
      business: 'Uriri <Duka>',
      staff: 'Jane',
      kind: 'Customers',
      fileName: 'c.csv',
      counts: { 'customers removed': 3 },
      undone: 'Wrong list',
      url: null,
    });
    expect(m.subject).toBe('ZARODA undid an import for Uriri <Duka>');
    expect(m.text).toContain('3 customers removed. Reason: Wrong list');
    expect(m.html).toContain('Uriri &lt;Duka&gt;');
    expect(m.html).not.toContain('href');
  });
});
