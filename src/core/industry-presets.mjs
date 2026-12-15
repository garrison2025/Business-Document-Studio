const presets={
 "/invoice/contractor/":{label:"Subcontractor",scope:"Project / upstream contractor / trade / work phase / retention terms",charges:[["subcontract","Subcontracted work"],["materials","Materials"],["equipment","Equipment"]]},
 "/invoice/cleaning/":{label:"Window cleaning",scope:"Window count / glass type / interior or exterior / floor and access",charges:[["windows","Interior window cleaning"],["windows","Exterior window cleaning"],["extra","Agreed floor or access surcharge"]]},
 "/invoice/web-development/":{label:"Software development",scope:"Milestone / deliverables / hours / maintenance terms",charges:[["development","Billable development hours"],["milestone","Separately agreed milestone fee"],["maintenance","Separately agreed maintenance period"],["expense","Approved expenses"]]},
 "/invoice/rental/":{label:"Monthly rent",scope:"Rental property address / billing month / lease reference / payment terms; refundable deposit is separate",charges:[["rent-period","Agreed monthly rent"]]},
 "/estimate/cleaning/":{label:"Carpet cleaning",scope:"Measured carpet area / cleaning method / access / separately priced treatment / exclusions",charges:[["carpet","Carpet cleaning by measured area"],["extra","Separately priced treatment"]]} 
};
function presetFor(path){return presets[path]||null}
export {presetFor};
