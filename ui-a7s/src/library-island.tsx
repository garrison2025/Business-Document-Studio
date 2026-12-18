import { hydrateRoot } from 'react-dom/client'
import { LibraryDesk } from './bds/LibraryDesk'
const node = document.getElementById('bds-library-island')
if (node) hydrateRoot(node, <LibraryDesk />)
