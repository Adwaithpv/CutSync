// Local installations use the Node API. The Pages build runs in a browser
// under the repository subdirectory, including on forks of the project.
export const hosted = import.meta.env?.MODE === 'pages'
export const asset = (path) => (hosted ? './' : '/') + path
