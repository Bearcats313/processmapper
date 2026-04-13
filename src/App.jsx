import React, { useEffect, useState, useCallback } from 'react';
import ReactFlow, { Background, Controls, applyNodeChanges, applyEdgeChanges } from 'reactflow';
import 'reactflow/dist/style.css';
import ELK from 'elkjs/lib/elk.bundled.js';

const elk = new ELK();

// ... (Keep your existing elkGraph JSON exactly as it is, including the width: 1000)
const elkGraph = {
  id: "root",
  layoutOptions: {
    "elk.algorithm": "layered",
    "elk.direction": "DOWN",
    "elk.edgeRouting": "ORTHOGONAL",
    "elk.hierarchyHandling": "INCLUDE_CHILDREN",
    "elk.spacing.nodeNode": "40"
  },
  children: [
    {
      id: "lane_ipm",
      width: 1000, // Forces the full row width
      layoutOptions: { 
        "elk.algorithm": "layered",
        "elk.direction": "RIGHT", 
        "elk.padding": "[top=60,left=20,bottom=20,right=20]" 
      },
      labels: [{ text: "IPM" }],
      children: [
        { id: "ready_install", width: 140, height: 60, labels: [{ text: "Ready for install" }], shape: "pill" },
        { id: "create_sys_asset", width: 180, height: 80, labels: [{ text: "Creates 'System' asset" }] },
        { id: "create_main_wo", width: 180, height: 80, labels: [{ text: "Creates main work order\nwith service appointment" }] },
        { id: "ipm_reviews", width: 180, height: 80, labels: [{ text: "IPM reviews information" }] },
        { id: "case_closed", width: 140, height: 60, labels: [{ text: "Case closed" }], shape: "pill" }
      ]
    },
    {
      id: "lane_system",
      width: 1000,
      layoutOptions: { 
        "elk.algorithm": "layered",
        "elk.direction": "RIGHT",
        "elk.padding": "[top=60,left=20,bottom=20,right=20]" 
      },
      labels: [{ text: "System" }],
      children: [
        { id: "warranty_update", width: 200, height: 80, labels: [{ text: "Warranty end dates updated\n(max 15 mo. From shipment*)" }] },
        { id: "system_config", width: 200, height: 80, labels: [{ text: "System config updated with all\nassets on startup work orders" }] }
      ]
    },
    {
      id: "lane_fse",
      width: 1000,
      layoutOptions: { 
        "elk.algorithm": "layered",
        "elk.direction": "RIGHT",
        "elk.padding": "[top=60,left=20,bottom=20,right=20]" 
      },
      labels: [{ text: "FSE / Service Resource" }],
      children: [
        { id: "arrives_site", width: 200, height: 80, labels: [{ text: "Arrives on site -\nservice appointment to In Progress" }] },
        { id: "unboxes", width: 180, height: 80, labels: [{ text: "Unboxes all assets" }] },
        { id: "child_wo", width: 200, height: 80, labels: [{ text: "Creates additional 'child' work\norders - one per serialized asset" }] },
        { id: "conducts_install", width: 180, height: 80, labels: [{ text: "Conducts installation" }], shape: "dashed" },
        { id: "completes_service", width: 180, height: 80, labels: [{ text: "Completes service\nappointment / work orders" }] }
      ]
    }
  ],
  edges: [
    { id: "e1", sources: ["ready_install"], targets: ["create_sys_asset"] },
    { id: "e2", sources: ["create_sys_asset"], targets: ["create_main_wo"] },
    { id: "e_end", sources: ["ipm_reviews"], targets: ["case_closed"] },
    { id: "e3", sources: ["arrives_site"], targets: ["unboxes"] },
    { id: "e4", sources: ["unboxes"], targets: ["child_wo"] },
    { id: "e5", sources: ["child_wo"], targets: ["conducts_install"] },
    { id: "e6", sources: ["conducts_install"], targets: ["completes_service"] },
    { id: "e7", sources: ["warranty_update"], targets: ["system_config"] },
    { id: "cross1", sources: ["create_main_wo"], targets: ["arrives_site"] },
    { id: "cross2", sources: ["completes_service"], targets: ["ipm_reviews"] },
    { id: "cross3", sources: ["completes_service"], targets: ["warranty_update"] }
  ]
};

export default function App() {
  const [nodes, setNodes] = useState([]);
  const [edges, setEdges] = useState([]);

  // --- NEW: Handlers to enable dragging ---
  const onNodesChange = useCallback(
    (changes) => setNodes((nds) => applyNodeChanges(changes, nds)),
    [setNodes]
  );
  const onEdgesChange = useCallback(
    (changes) => setEdges((eds) => applyEdgeChanges(changes, eds)),
    [setEdges]
  );

  // --- NEW: Handler for clicking nodes ---
  const onNodeClick = useCallback((event, node) => {
    // Prevent clicking on the giant background swimlanes from triggering alerts
    if (node.type !== 'group') {
      alert(`SOP Action Triggered for:\n\n${node.data.label}`);
    }
  }, []);

  useEffect(() => {
    const getLayout = async () => {
      try {
        const layout = await elk.layout(elkGraph);
        const rfNodes = [];

        const processNode = (node, parentId = null) => {
          let borderRadius = '8px';
          let borderStyle = 'solid';
          
          if (node.shape === 'pill') borderRadius = '30px';
          if (node.shape === 'dashed') borderStyle = 'dashed';

          const rfNode = {
            id: node.id,
            position: { x: node.x, y: node.y },
            data: { label: node.labels?.[0]?.text || node.id },
          };

          if (parentId) {
            rfNode.parentNode = parentId;
            rfNode.extent = 'parent'; // <-- This keeps dragged nodes locked inside their specific swimlane!
            rfNode.style = {
              width: node.width,
              height: node.height,
              backgroundColor: '#fff',
              border: `2px ${borderStyle} #1155cc`,
              borderRadius: borderRadius,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '12px',
              fontWeight: '600',
              color: '#1155cc',
              padding: '10px',
              textAlign: 'center',
              whiteSpace: 'pre-line' 
            };
          } else if (node.children) {
            rfNode.type = 'group';
            rfNode.style = {
              width: node.width,
              height: node.height,
              backgroundColor: 'rgba(240, 248, 255, 0.4)', 
              border: '2px solid #666',
              fontSize: '18px',
              fontWeight: 'bold',
              color: '#333',
              paddingTop: '20px' 
            };
          }

          rfNodes.push(rfNode);

          if (node.children) {
            node.children.forEach((child) => processNode(child, node.id));
          }
        };

        layout.children.forEach((child) => processNode(child));

        const rfEdges = elkGraph.edges.map((edge) => ({
          id: edge.id,
          source: edge.sources[0],
          target: edge.targets[0],
          type: 'smoothstep',
          animated: true,
          style: { stroke: '#4A86E8', strokeWidth: 2 }
        }));

        setNodes(rfNodes);
        setEdges(rfEdges);
      } catch (error) {
        console.error("ELK Layout Error:", error);
      }
    };

    getLayout();
  }, []);

  return (
    <div style={{ width: '100vw', height: '100vh', backgroundColor: '#f4f6f8' }}>
      <ReactFlow 
        nodes={nodes} 
        edges={edges} 
        onNodesChange={onNodesChange} // <-- Added dragging capability
        onEdgesChange={onEdgesChange} 
        onNodeClick={onNodeClick}     // <-- Added clicking capability
        fitView
      >
        <Background color="#ccc" gap={20} />
        <Controls />
      </ReactFlow>
    </div>
  );
}