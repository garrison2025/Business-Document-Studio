import groups from './industry-groups.json'
import entries from './library-index.json'

const byExample = new Map(entries.map(item => [item.example, item]))

export function LibraryDirectory() {
  return <div className="bds-directory-rest">
    <div className={"details"}>
      <section>
        <h2>{"Start with a clean copy"}</h2>
        <p>{"Choose a document design, then select the file format. No registration or personal details are required."}</p>
        <p>{"Keep an untouched blank copy. Open the separate preview to see sample names and prices without adding them to the file you send."}</p>
      </section>
    </div>
    <nav className={"directory-jump"} aria-label={"Template categories"}>
      <a className={"secondary"} href={"#by-format"}>{"By file format"}</a>
      <a className={"secondary"} href={"#by-industry"}>{"By industry"}</a>
      <a className={"secondary"} href={"/invoice-templates/word/"}>{"12 Word designs"}</a>
    </nav>
    <section className={"group directory-formats"} id={"by-format"}>
      <h2>{"Compare invoicing templates by file format"}</h2>
      <p>For a fixed copy, send a PDF. If you adjust quantities every month, keep an Excel master and export a fresh PDF after checking the total. For a one-off letter with a long scope of work, start with Word.</p>
      <div className={"tools"}>
        <article className={"tool"}>
          <h3>
            <a href={"/invoice-templates/pdf/"}>{"PDF"}</a>
          </h3>
          <p>{"Blank printable US Letter; separate fillable A4 and Letter options."}</p>
          <a className={"secondary"} download={""} href={"/invoice-templates/pdf/printable-letter.pdf"}>{"Print blank PDF"}</a>
          <a href={"/invoice-templates/pdf/"}>{"View all PDF options"}</a>
        </article>
        <article className={"tool"}>
          <h3>
            <a href={"/invoice-templates/word/"}>{"Word"}</a>
          </h3>
          <p>{"Twelve original editable layouts; manual amounts."}</p>
          <a className={"secondary"} download={""} href={"/invoice-templates/word/invoice-classic.docx"}>{"Download Classic DOCX"}</a>
          <a href={"/invoice-templates/word/"}>{"View all Word options"}</a>
        </article>
        <article className={"tool"}>
          <h3>
            <a href={"/invoice-templates/excel/"}>{"Excel"}</a>
          </h3>
          <p>{"Five USD item rows; formula limits apply."}</p>
          <a className={"secondary"} download={""} href={"/invoice-templates/excel/invoice-template.xlsx"}>{"Download formula XLSX"}</a>
          <a href={"/invoice-templates/excel/"}>{"View all Excel options"}</a>
        </article>
        <article className={"tool"}>
          <h3>
            <a href={"/invoice-templates/google-docs/"}>{"Google Docs"}</a>
          </h3>
          <p>{"Import into Docs yourself; not a native shared Google document."}</p>
          <a className={"secondary"} download={""} href={"/invoice-templates/google-docs/blank-template.docx"}>{"Download importable DOCX"}</a>
          <a href={"/invoice-templates/google-docs/"}>{"View all Google Docs options"}</a>
        </article>
        <article className={"tool"}>
          <h3>
            <a href={"/invoice-templates/google-sheets/"}>{"Google Sheets"}</a>
          </h3>
          <p>{"Import and verify formulas; not a native shared Sheet."}</p>
          <a className={"secondary"} download={""} href={"/invoice-templates/google-sheets/invoice-template.xlsx"}>{"Download importable XLSX"}</a>
          <a href={"/invoice-templates/google-sheets/"}>{"View all Google Sheets options"}</a>
        </article>
      </div>
    </section>
    <section className={"group"} id={"by-industry"}>
      <h2>{"Browse invoice templates by industry"}</h2>
      <p>{"Choose the industry for its own blank Word file, original example, fields and local generator. Download the blank file without entering personal details."}</p>
      <div className="industry-directory">
        {groups.map(({label, slugs}) => <details key={label}>
          <summary>{label} <span>{slugs.length}</span></summary>
          <div className="directory-list">
            {slugs.map(slug => {
              const entry = byExample.get('/invoice/' + slug + '/')
              const word = entry?.downloads.find(file => file.href.endsWith('/blank-template.docx'))
              if (!entry || !word) throw new Error('Missing invoice template for ' + slug)
              return <div key={slug}>
                <a href={entry.example}>{entry.title}</a>
                <a download="" href={word.href} aria-label={'Download ' + entry.title + ' as Word'}>Blank DOCX</a>
              </div>
            })}
          </div>
        </details>)}
      </div>
    </section>
    <section className={"priority"} id={"receipt-example"}>
      <div className={"sample"}>
        <p className="eyebrow">FICTIONAL EXAMPLE</p>
        <h2>Which file would a repair shop use?</h2>
        <p>A technician takes a blank <a href="/invoice-templates/pdf/">PDF</a> to a job without a laptop.</p>
        <p>Back at the desk, the shop can calculate parts and labor in the <a href="/invoice-templates/excel/">Excel workbook</a>.</p>
        <p>For a long repair description with an agreed price, pick an <a href="/invoice-templates/word/">editable Word layout</a>.</p>
      </div>
      <div className={"sample"}>
        <h2 id={"blank-word"}>{"Download a blank Word template"}</h2>
        <p>{"Editable DOCX with blank fields. No account or personal data required."}</p>
        <a className={"primary"} download={""} href={"/invoice-templates/blank-template.docx"}>{"Download blank Word"}</a>
        <h2 className={"section-space"}>{"Find the file that fits the job"}</h2>
        <ol>
          <li>{"Browse five file formats or expand one of five industry groups to choose a template that fits your work."}</li>
          <li>{"Download a blank file or open the template gallery to select from twelve designs and five format pages."}</li>
          <li>{"Fill in the details and check calculations, file compatibility and print layout before issuing."}</li>
        </ol>
      </div>
    </section>
    <section className={"questions"}>
      <h2>{"Which template fits your workflow?"}</h2>
      <details>
        <summary>{"Which file format should I choose?"}</summary>
        <p>{"DOCX is intended for text editing, XLSX for formula-based calculations, and PDF for printing. Google Docs and Sheets use compatible imported files."}</p>
      </details>
      <details>
        <summary>{"Can I customize the invoice template?"}</summary>
        <p>{"The DOCX has editable fields and rows. The gallery also has different preview and Word designs."}</p>
      </details>
      <details>
        <summary>{"Are the sample invoice details real?"}</summary>
        <p>{"No. Examples are fictional and must not be issued as actual commercial documents."}</p>
      </details>
      <p>
        <a href={"/invoice-templates/pdf/"}>{"PDF templates"}</a>{" · "}
        <a href={"/invoice-templates/word/"}>{"Word templates"}</a>{" · "}
        <a href={"/invoice-templates/excel/"}>{"Excel templates"}</a>{" · "}
        <a href={"/invoice-templates/google-docs/"}>{"Google Docs templates"}</a>{" · "}
        <a href={"/invoice-templates/google-sheets/"}>{"Google Sheets templates"}</a>
      </p>
    </section>
    <section className={"group"}>
      <h2>{"Related tools"}</h2>
      <div className={"tools"}>
        <a className={"tool"} href={"/invoice-generator/"}>
          <strong>{"Invoice generator"}</strong>
          <span>{"Create a free itemized service or product invoice online with discounts, taxes, shipping and due dates. Download Word or printable PDF templates."}</span>
        </a>
        <a className={"tool"} href={"/invoice-templates/word/"}>
          <strong>{"Word invoice templates"}</strong>
          <span>{"Choose a design and download an editable DOCX with tables."}</span>
        </a>
        <a className={"tool"} href={"/invoice-templates/excel/"}>
          <strong>{"Excel invoice templates"}</strong>
          <span>{"Download an XLSX invoice with editable quantity, unit price, tax and shipping formulas."}</span>
        </a>
        <a className={"tool"} href={"/invoice/auto-repair/"}>
          <strong>{"Auto repair invoice"}</strong>
          <span>{"Create a mechanic, auto shop or vehicle repair invoice with repair order, vehicle details, parts and labor. Download blank Word or printable PDF files."}</span>
        </a>
        <a className={"tool"} href={"/invoice-templates/google-docs/"}>
          <strong>{"Google Docs invoice templates"}</strong>
          <span>{"Download an editable DOCX to import into Google Docs."}</span>
        </a>
      </div>
    </section>
  </div>
}
