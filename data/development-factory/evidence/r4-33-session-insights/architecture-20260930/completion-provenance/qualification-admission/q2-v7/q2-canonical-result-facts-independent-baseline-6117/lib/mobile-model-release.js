export function evaluateMobileModelRelease({ androidArtifact, iosArtifact, expectedModel = null }) {
  const artifacts = { android: androidArtifact, ios: iosArtifact };
  const issues = [];
  for (const [platform, artifact] of Object.entries(artifacts)) {
    if (!artifact) {
      issues.push(`${platform}_artifact_missing`);
      continue;
    }
    if (artifact.schema_version !== 'maestro-local-model-comparison-v1') issues.push(`${platform}_schema_invalid`);
    if (artifact.role !== 'mobile_device_gate') issues.push(`${platform}_role_not_mobile_device_gate`);
    if (artifact.device_metrics?.platform !== platform) issues.push(`${platform}_platform_mismatch`);
    if (artifact.summary?.interactions_completed !== 300) issues.push(`${platform}_full_corpus_missing`);
    if (artifact.summary?.core_gate?.pass !== true) issues.push(`${platform}_core_gate_failed`);
    if (artifact.summary?.mobile_gate?.pass !== true) issues.push(`${platform}_mobile_gate_failed`);
    if (artifact.summary?.mobile_selection_eligible !== true) issues.push(`${platform}_not_mobile_selection_eligible`);
    if (artifact.inputs?.mobile_metrics_source !== 'device_loopback_bridge') {
      issues.push(`${platform}_metrics_not_captured_from_device_bridge`);
    }
    if (artifact.candidate?.provider !== 'device_local_openai_compatible') {
      issues.push(`${platform}_provider_not_device_local`);
    }
    if (expectedModel && artifact.candidate?.model !== expectedModel) issues.push(`${platform}_model_mismatch`);
  }

  if (androidArtifact && iosArtifact) {
    if (androidArtifact.candidate?.model !== iosArtifact.candidate?.model) issues.push('cross_platform_model_mismatch');
    if (androidArtifact.inputs?.corpus_sha256 !== iosArtifact.inputs?.corpus_sha256) issues.push('cross_platform_corpus_mismatch');
    if (androidArtifact.inputs?.runtime_sha256 !== iosArtifact.inputs?.runtime_sha256) issues.push('cross_platform_maestro_runtime_mismatch');
    if (androidArtifact.device_metrics?.model_sha256 !== iosArtifact.device_metrics?.model_sha256) {
      issues.push('cross_platform_model_artifact_hash_mismatch');
    }
  }

  return {
    pass: issues.length === 0,
    issues,
    model: androidArtifact?.candidate?.model || iosArtifact?.candidate?.model || expectedModel,
    platforms: Object.fromEntries(Object.entries(artifacts).map(([platform, artifact]) => [platform, {
      device_model: artifact?.device_metrics?.device_model || null,
      runtime: artifact?.device_metrics?.runtime || null,
      core_pass: artifact?.summary?.core_gate?.pass === true,
      mobile_pass: artifact?.summary?.mobile_gate?.pass === true,
    }])),
  };
}
