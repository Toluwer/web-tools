# Frontend

The shell constructs a horizontal navigation system and uses Oranges components for navigation, launcher, and the supported controls. The home, tester, school, and chat templates are independently composed; the document and assistant renderers construct their main buttons and fields with Oranges. Specialized content renderers, dialogs, editor surfaces, and existing application engines retain their stable hooks for compatibility. The browser uses a separate address-first chrome. Build with `npm run build` and verify with `npm run test:ui`.

The shared application stylesheet is authored independently of the original frontend. The movie workspace, assistant view and assistant settings have their own templates. Document and slide preview geometry is isolated in `content-preview.css` so presentation changes do not alter exported content.
