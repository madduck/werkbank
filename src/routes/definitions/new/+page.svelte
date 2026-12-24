<script lang="ts">
  import DefinitionEditor from "#lib/bpmn/DefinitionEditor.svelte";
  import { newProcess } from "#lib/bpmn/new-process";
</script>

<DefinitionEditor base={null} source={newProcess()} />
