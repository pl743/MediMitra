export function isPublishedLabReport(report) {
  if (report.status !== undefined && report.status !== null) {
    return report.status === 'published';
  }
  return report.verificationStatus === 'approved' || report.verificationStatus === undefined;
}
