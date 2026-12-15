const presets={
 "/invoice/contractor/":{label:"Subcontractor",scope:"Project / upstream contractor / trade / work phase / retention terms",charges:[["subcontract","Subcontracted work"],["materials","Materials"],["equipment","Equipment"]]},
 "/invoice/cleaning/":{label:"Window cleaning",scope:"Window count / glass type / interior or exterior / floor and access",charges:[["windows","Interior window cleaning"],["windows","Exterior window cleaning"],["extra","Agreed floor or access surcharge"]]},
 "/invoice/web-development/":{label:"Software development",scope:"Milestone / deliverables / hours / maintenance terms",charges:[]}
};
function presetFor(path){return presets[path]||null}
export {presetFor};
