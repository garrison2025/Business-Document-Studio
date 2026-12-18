export function LibraryDirectory() {
  return <div className="bds-directory-rest">
    <div className={"details"}>
      <section>
        <h2>{"How to use this tool"}</h2>
        <p>{"Choose a document design, then select the file format. No registration or personal details are required."}</p>
        <p>{"Verify the document before use."}</p>
      </section>
    </div>
    <nav className={"directory-jump"} aria-label={"Template categories"}>
      <a className={"secondary"} href={"#by-format"}>{"By file format"}</a>
      <a className={"secondary"} href={"#by-industry"}>{"By industry"}</a>
      <a className={"secondary"} href={"/invoice-templates/word/"}>{"12 Word designs"}</a>
    </nav>
    <section className={"group directory-formats"} id={"by-format"}>
      <h2>{"Browse invoice templates by file format"}</h2>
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
      <div className={"industry-directory"}>
        <details>
          <summary>{"Construction & trades "}
            <span>{"8"}</span>
          </summary>
          <div className={"directory-list"}>
            <div>
              <a href={"/invoice/contractor/"}>{"Contractor invoice"}</a>
              <a download={""} href={"/invoice/contractor/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
            <div>
              <a href={"/invoice/construction/"}>{"Construction invoice"}</a>
              <a download={""} href={"/invoice/construction/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
            <div>
              <a href={"/invoice/electrical/"}>{"Electrical invoice"}</a>
              <a download={""} href={"/invoice/electrical/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
            <div>
              <a href={"/invoice/handyman/"}>{"Handyman invoice"}</a>
              <a download={""} href={"/invoice/handyman/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
            <div>
              <a href={"/invoice/hvac/"}>{"HVAC invoice"}</a>
              <a download={""} href={"/invoice/hvac/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
            <div>
              <a href={"/invoice/painting/"}>{"Painting invoice"}</a>
              <a download={""} href={"/invoice/painting/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
            <div>
              <a href={"/invoice/plumbing/"}>{"Plumbing invoice"}</a>
              <a download={""} href={"/invoice/plumbing/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
            <div>
              <a href={"/invoice/roofing/"}>{"Roofing invoice"}</a>
              <a download={""} href={"/invoice/roofing/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
          </div>
        </details>
        <details>
          <summary>{"Home & property services "}
            <span>{"7"}</span>
          </summary>
          <div className={"directory-list"}>
            <div>
              <a href={"/invoice/appliance-repair/"}>{"Appliance repair invoice"}</a>
              <a download={""} href={"/invoice/appliance-repair/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
            <div>
              <a href={"/invoice/cleaning/"}>{"Cleaning invoice"}</a>
              <a download={""} href={"/invoice/cleaning/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
            <div>
              <a href={"/invoice/landscaping/"}>{"Landscaping invoice"}</a>
              <a download={""} href={"/invoice/landscaping/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
            <div>
              <a href={"/invoice/lawn-care/"}>{"Lawn care invoice"}</a>
              <a download={""} href={"/invoice/lawn-care/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
            <div>
              <a href={"/invoice/moving-company/"}>{"Moving company invoice"}</a>
              <a download={""} href={"/invoice/moving-company/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
            <div>
              <a href={"/invoice/pest-control/"}>{"Pest control invoice"}</a>
              <a download={""} href={"/invoice/pest-control/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
            <div>
              <a href={"/invoice/tree-service/"}>{"Tree service invoice"}</a>
              <a download={""} href={"/invoice/tree-service/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
          </div>
        </details>
        <details>
          <summary>{"Vehicles & transport "}
            <span>{"4"}</span>
          </summary>
          <div className={"directory-list"}>
            <div>
              <a href={"/invoice/auto-repair/"}>{"Auto repair invoice"}</a>
              <a download={""} href={"/invoice/auto-repair/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
            <div>
              <a href={"/invoice/car-rental/"}>{"Car rental invoice"}</a>
              <a download={""} href={"/invoice/car-rental/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
            <div>
              <a href={"/invoice/towing/"}>{"Towing invoice"}</a>
              <a download={""} href={"/invoice/towing/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
            <div>
              <a href={"/invoice/trucking/"}>{"Trucking invoice"}</a>
              <a download={""} href={"/invoice/trucking/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
          </div>
        </details>
        <details>
          <summary>{"Professional & creative services "}
            <span>{"7"}</span>
          </summary>
          <div className={"directory-list"}>
            <div>
              <a href={"/invoice/consulting/"}>{"Consulting invoice"}</a>
              <a download={""} href={"/invoice/consulting/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
            <div>
              <a href={"/invoice/freelance/"}>{"Freelance invoice"}</a>
              <a download={""} href={"/invoice/freelance/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
            <div>
              <a href={"/invoice/graphic-design/"}>{"Graphic design invoice"}</a>
              <a download={""} href={"/invoice/graphic-design/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
            <div>
              <a href={"/invoice/hourly/"}>{"Hourly invoice"}</a>
              <a download={""} href={"/invoice/hourly/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
            <div>
              <a href={"/invoice/photography/"}>{"Photography invoice"}</a>
              <a download={""} href={"/invoice/photography/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
            <div>
              <a href={"/invoice/videography/"}>{"Videography invoice"}</a>
              <a download={""} href={"/invoice/videography/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
            <div>
              <a href={"/invoice/web-development/"}>{"Web development invoice"}</a>
              <a download={""} href={"/invoice/web-development/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
          </div>
        </details>
        <details>
          <summary>{"Hospitality, events & rentals "}
            <span>{"6"}</span>
          </summary>
          <div className={"directory-list"}>
            <div>
              <a href={"/invoice/catering/"}>{"Catering invoice"}</a>
              <a download={""} href={"/invoice/catering/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
            <div>
              <a href={"/invoice/daycare/"}>{"Daycare invoice"}</a>
              <a download={""} href={"/invoice/daycare/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
            <div>
              <a href={"/invoice/dj/"}>{"DJ invoice"}</a>
              <a download={""} href={"/invoice/dj/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
            <div>
              <a href={"/invoice/hotel/"}>{"Hotel invoice"}</a>
              <a download={""} href={"/invoice/hotel/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
            <div>
              <a href={"/invoice/musician/"}>{"Musician invoice"}</a>
              <a download={""} href={"/invoice/musician/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
            <div>
              <a href={"/invoice/rental/"}>{"Rental invoice"}</a>
              <a download={""} href={"/invoice/rental/blank-template.docx"}>{"Blank DOCX"}</a>
            </div>
          </div>
        </details>
      </div>
    </section>
    <section className={"priority"} id={"receipt-example"}>
      <div className={"sample"}>
        <p className={"eyebrow"}>{"FICTIONAL EXAMPLE"}</p>
        <h2>{"INVOICE"}</h2>
        <dl>
          <div>
            <dt>{"Business"}</dt>
            <dd>{"Example Studio (fictional)"}</dd>
          </div>
          <div>
            <dt>{"Bill to"}</dt>
            <dd>{"Example Client (fictional)"}</dd>
          </div>
          <div>
            <dt>{"Invoice number"}</dt>
            <dd>{"EXAMPLE-001"}</dd>
          </div>
          <div>
            <dt>{"Issue date"}</dt>
            <dd>{"2026-12-01"}</dd>
          </div>
          <div>
            <dt>{"Due date"}</dt>
            <dd>{"2026-12-31"}</dd>
          </div>
          <div>
            <dt>{"Currency"}</dt>
            <dd>{"USD"}</dd>
          </div>
        </dl>
        <table>
          <thead>
            <tr>
              <th scope={"col"}>{"Description"}</th>
              <th scope={"col"}>{"Qty"}</th>
              <th scope={"col"}>{"Unit price"}</th>
              <th scope={"col"}>{"Tax %"}</th>
              <th scope={"col"}>{"Gross"}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{"Illustrative service"}</td>
              <td>{"2"}</td>
              <td>{"50.00"}</td>
              <td>{"0"}</td>
              <td>{"100.00"}</td>
            </tr>
            <tr>
              <td>{"Illustrative materials"}</td>
              <td>{"1"}</td>
              <td>{"25.00"}</td>
              <td>{"0"}</td>
              <td>{"25.00"}</td>
            </tr>
          </tbody>
        </table>
        <dl>
          <div>
            <dt>{"Subtotal"}</dt>
            <dd>{"125.00"}</dd>
          </div>
          <div>
            <dt>{"Discount"}</dt>
            <dd>{"0.00"}</dd>
          </div>
          <div>
            <dt>{"Tax"}</dt>
            <dd>{"0.00"}</dd>
          </div>
          <div>
            <dt>{"Total"}</dt>
            <dd>{"USD 125.00"}</dd>
          </div>
        </dl>
        <p className={"small"}>{"FICTIONAL EXAMPLE - NOT A REAL INVOICE"}</p>
      </div>
      <div className={"sample"}>
        <h2 id={"blank-word"}>{"Download a blank Word template"}</h2>
        <p>{"Editable DOCX with blank fields. No account or personal data required."}</p>
        <a className={"primary"} download={""} href={"/invoice-templates/blank-template.docx"}>{"Download blank Word"}</a>
        <h2 className={"section-space"}>{"How to complete the document"}</h2>
        <ol>
          <li>{"Browse five file formats or expand one of five industry groups to choose a template that fits your work."}</li>
          <li>{"Download a blank file or open the template gallery to select from twelve designs and five format pages."}</li>
          <li>{"Fill in the details and check calculations, file compatibility and print layout before issuing."}</li>
        </ol>
      </div>
    </section>
    <section className={"questions"}>
      <h2>{"Common questions"}</h2>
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
