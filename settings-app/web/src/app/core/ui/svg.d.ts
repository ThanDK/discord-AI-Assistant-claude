// Files the build emits with a hashed name (angular.json loader): importing one gives its address.
declare module '*.svg' {
  const url: string;
  export default url;
}
